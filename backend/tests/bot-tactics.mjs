import assert from 'node:assert/strict';
import {chooseBotAction} from '../lib/bots.js';
import {coreLegal,chessSearch} from '../lib/chess-search.js';
import {simulateBotAction,positionValue,botView} from '../lib/bot-tactics.js';
import {applyAction} from '../lib/arena.js';
import {Chess} from '../../docs/vendor/chess.js';
import {freshPowers} from '../../docs/abilities.js';
import {initialMulti,applyMulti,MULTI_MODES} from '../../docs/multiplayer-rules.js';
import {initialExtra,applyExtra,EXTRA_MODES} from '../../docs/extra-rules.js';
import {STANDARD_BOOK,VARIANT_BOOK} from '../lib/opening-data.js';
import {bookCandidates,formationKey} from '../lib/opening-book.js';
const now=1000000000;
function duel(fen=new Chess().fen()){return {mode:'classic',fen,baseFen:fen,moves:[],phase:'playing',turn:fen.split(' ')[1],players:{w:'White',b:'Black'},bots:{w:{level:'hard'},b:{level:'hard'}},clocks:{w:900,b:900},turnStartedAt:now,plies:30,actions:[],captured:{w:[],b:[]},abilities:freshPowers(),portalIndex:0,scouts:{w:true,b:true},revealed:{w:[],b:[]},ended:null}}
function multi(mode,board){const s=initialMulti(mode,900,'Bot','three-v1');s.phase='playing';s.plies=40;for(const id of Object.keys(s.players))s.players[id]='Player';s.bots={p0:{level:'hard'}};s.multi.board=board;return s}
const piece=(owner,type)=>({owner,type}),pick=s=>chooseBotAction(s,s.turn,now,{random:()=>0});
// The fast adapter must remain identical to the vendored public legal generator.
let seed=123,c=new Chess();for(let ply=0;ply<70;ply++){
 const legal=c.moves({verbose:true}),publicKeys=legal.map(m=>m.from+m.to+(m.promotion||'')).sort(),fastKeys=coreLegal(c.fen()).map(m=>m.from+m.to+(m.promotion||'')).sort();assert.deepEqual(fastKeys,publicKeys);if(!legal.length)break;seed=(Math.imul(seed,1664525)+1013904223)>>>0;c.move(legal[seed%legal.length]);
}
for(const fen of ['r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1','7k/P7/8/8/8/8/8/7K w - - 0 1','4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1'])assert.deepEqual(coreLegal(fen).map(m=>m.from+m.to+(m.promotion||'')).sort(),new Chess(fen).moves({verbose:true}).map(m=>m.from+m.to+(m.promotion||'')).sort());
// Every prepared classical entry is legal in its exact recorded position.
for(const[key,entries]of Object.entries(STANDARD_BOOK))for(const e of entries)assert.ok(new Chess(key+' 0 1').move({from:e.from,to:e.to}));
assert.ok(Object.keys(STANDARD_BOOK).length>=50);assert.ok(Object.keys(VARIANT_BOOK).length>=300);
let s=duel();s.plies=0;const book=bookCandidates(s,'w',coreLegal(s.fen),'hard');assert.ok(book.some(m=>m.from==='e2'&&m.to==='e4'));assert.ok(book.some(m=>m.from==='d2'&&m.to==='d4'));const opening=pick(s);assert.ok(book.some(m=>m.from===opening.from&&m.to===opening.to),'Bot actually uses a prepared opening');
s=duel('1r4k1/5ppp/8/8/8/8/1p3PPP/1Q4K1 w - - 0 1');const before=structuredClone(s),a=pick(s);assert.notEqual(a.to,'b2','Do not sacrifice a queen for a rook-defended pawn');assert.deepEqual(s,before,'Searching never mutates the game');
s=duel('7k/5Q2/6K1/8/8/8/8/8 w - - 0 1');const mate=pick(s);applyAction(s,'w',mate,'test',now);assert.equal(s.winner,'w','Take immediate mate');
s=duel('rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2');const lure=coreLegal(s.fen).map(action=>({action,score:action.from==='g2'&&action.to==='g4'?100000:-100000}));const protectedMove=chessSearch(s,'w',lure,'hard',()=>0,{nodeBudget:60});assert.notDeepEqual([protectedMove.from,protectedMove.to],['g2','g4'],'A partial deeper search must never forget a proven mate threat');
// A hostile army later in the rotation still threatens the king.
s=multi('four',{'6,10':piece('p0','k'),'6,5':piece('p0','r'),'9,12':piece('p0','p'),'6,3':piece('p3','r'),'13,3':piece('p3','k'),'0,3':piece('p1','k'),'3,0':piece('p2','k'),'5,5':piece('p1','p')});let move=pick(s);let next=simulateBotAction(s,'p0',move,now);const enemy={...next,turn:'p3',multi:{...next.multi,cursor:next.multi.order.indexOf('p3')}};assert.throws(()=>applyMulti(structuredClone(enemy),'p3',{type:'move',from:'6,3',to:Object.entries(next.multi.board).find(([,p])=>p.owner==='p0'&&p.type==='k')[0]},'test',now),'The king must escape or the attack must be blocked');
s=multi('linkedkings',{'3,13':piece('p0','k'),'6,5':piece('p0','r'),'9,12':piece('p0','p'),'7,7':piece('p2','k'),'7,3':piece('p1','r'),'6,3':piece('p1','p'),'0,3':piece('p1','k'),'13,3':piece('p3','k')});move=pick(s);assert.deepEqual([move.from,move.to],['6,5','7,5'],'Block a lethal attack against the partner king');
s=multi('teamatomic',{'3,13':piece('p0','k'),'6,10':piece('p0','r'),'7,7':piece('p2','k'),'6,7':piece('p1','p'),'5,7':piece('p3','q'),'0,3':piece('p1','k'),'13,3':piece('p3','k')});move=pick(s);assert.notEqual(move.to,'6,7','Do not explode the partner king');
s=initialExtra('shrinking',900,'Bot');s.players.p1='Other';s.phase='playing';s.plies=11;s.bots={p0:{level:'hard'}};s.extra.boards.A.pieces={a1:{color:'w',type:'k'},d4:{color:'w',type:'r'},e5:{color:'b',type:'k'},d5:{color:'b',type:'q'}};move=pick(s);assert.deepEqual([move.from,move.to],['a1','b2'],'Survive the shrinking ring instead of taking a free queen');
s=initialExtra('atomic',900,'Bot');s.players.p1='Other';s.phase='playing';s.bots={p0:{level:'hard'}};s.extra.boards.A.pieces={a1:{color:'w',type:'k'},d4:{color:'w',type:'r'},d1:{color:'w',type:'q'},d5:{color:'b',type:'p'},e5:{color:'b',type:'b'},h8:{color:'b',type:'k'}};move=pick(s);assert.notEqual(move.to,'d5','Evaluate the whole explosion, including own pieces');
// Secret mission assignments cannot change a choice or be copied into search state.
s=initialExtra('missions',900,'Bot');s.players.p1='Other';s.phase='playing';s.bots={p0:{level:'medium'}};const other=structuredClone(s);other.extra.missions.p1={piece:'n',target:'f3',arrived:true,captures:1};assert.deepEqual(botView(s,'p0'),botView(other,'p0'));assert.deepEqual(pick(s),pick(other));
// Search transitions use the same board effects and promotions as real actions.
for(const mode of [...Object.keys(MULTI_MODES),...Object.keys(EXTRA_MODES)]){
 const game=MULTI_MODES[mode]?initialMulti(mode,900,'Bot','three-v1'):initialExtra(mode,900,'Bot');game.phase='playing';for(const id of Object.keys(game.players))game.players[id]='Player';const seat=game.turn;game.bots={[seat]:{level:'easy'}};const action=pick(game);assert.ok(action,mode);const simulated=simulateBotAction(game,seat,action,now),actual=structuredClone(game);if(actual.multi)applyMulti(actual,seat,action,'test',now);else applyExtra(actual,seat,action,'test',now);assert.deepEqual(simulated.multi?.board||Object.fromEntries(Object.entries(simulated.extra.boards).map(([id,b])=>[id,b.pieces||{fen:b.fen,promoted:b.promoted}])),actual.multi?.board||Object.fromEntries(Object.entries(actual.extra.boards).map(([id,b])=>[id,b.pieces||{fen:b.fen,promoted:b.promoted}])),mode+' exact board effects');
}
console.log('PASS: prepared openings, legal-core parity, poisoned captures, mate, later armies, partner king, explosions, shrinking ring, private missions and real variant transitions.');
