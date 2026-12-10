import {Chess,portalMoves,PORTAL_LAYOUTS} from './rules.js';
import {applyAction} from './duel-rules.js';
import {multiMoves,applyMulti,friendly} from '../../docs/multiplayer-rules.js';
import {extraLegal,extraSeat,extraPieces,applyExtra,extraActive,ringOf,centerSquares,atomicDanger} from '../../docs/extra-rules.js';
import {isParty,canControl,partyOptions,publicParty,fromChess,toChess} from '../../docs/party-rules.js';
import {sharedMode,teamMode,teamOf,ZONES} from '../../docs/party-modes.js';
import {bookCandidates} from './opening-book.js';
import {chessSearch} from './chess-search.js';
import {legalCore} from '../../docs/chess-core.js';

export const BOT_VERSION=3;
export const VALUES={p:100,n:320,b:330,r:500,q:900,k:40000};
const WON=1000000;
export const sameSide=(s,a,b)=>s.extra?s.mode==='tandem'?extraSeat(s.mode,a).team===extraSeat(s.mode,b).team:a===b:s.multi?friendly(s.mode,a,b):a===b;
export function botView(s,seat){
  const {recording,receipts,botPlan,seatHashes,...rest}=s;const copy=structuredClone({...rest,actions:s.actions.slice(-8)});
  if(s.mode==='fogteams'){copy.multi=structuredClone(publicParty(s,seat).multi);delete copy.multi.fog;delete copy.multi.legal;copy.actions=[];copy.lastEvent=null}
  // The other player's secret mission is never an input to the search.
  if(s.mode==='missions')for(const id of Object.keys(copy.extra.missions))if(id!==seat)copy.extra.missions[id]={piece:'p',target:extraSeat(s.mode,id).color==='w'?'a1':'a8',arrived:false,captures:0};
  return copy;
}
export function legalBotActions(s,seat,now){
  if(s.phase!=='playing')return [];
  if(s.mode==='relay')return legalCore(new Chess(s.multi.fen),true).map(m=>({type:'move',from:fromChess(m.from),to:fromChess(m.to),san:m.san}));
  if(s.multi){if(!s.multi.alive[seat])return [];return Object.entries(s.multi.board).filter(([,p])=>isParty(s.mode)?canControl(s,seat,p):p.owner===seat).flatMap(([from])=>multiMoves(s,from).map(to=>({type:'move',from,to}))).concat(isParty(s.mode)?partyOptions(s,seat):[])}
  if(s.extra){const actions=extraLegal(s,seat,now,true);if(!actions.length&&!['realtime','shrinking'].includes(s.mode)){
    const info=extraSeat(s.mode,seat),board=s.extra.boards[info.board],check=board.pieces?atomicDanger(board.pieces,info.color):new Chess(board.fen).isCheck();s.phase='finished';s.winner=check?s.mode==='tandem'?(info.team==='red'?'blue':'red'):seat==='p0'?'p1':'p0':null;
  }return actions}
  const c=new Chess(s.fen);return s.mode==='chaos'?portalMoves(c,PORTAL_LAYOUTS[s.portalIndex]).map(m=>({type:'move',from:m.from,to:m.to,...(m.promotion?{promotion:m.promotion}:{}),san:m.san})):legalCore(c,true);
}
export function simulateBotAction(s,seat,action,now){
  const next=structuredClone(s);
  if(next.extra)applyExtra(next,seat,action,'search',now,true);
  else if(next.multi)applyMulti(next,seat,action,'search',now);
  else applyAction(next,seat,action,'search',now,true);
  if(next.extra&&next.phase==='playing'&&!['realtime','shrinking'].includes(next.mode)){
    const actor=extraActive(next).find(id=>extraSeat(next.mode,id).board===extraSeat(next.mode,seat).board),info=actor&&extraSeat(next.mode,actor),board=info&&next.extra.boards[info.board];
    if(board&&(board.pieces?atomicDanger(board.pieces,info.color):new Chess(board.fen).isCheck()))legalBotActions(next,actor,now);
  }
  return next;
}
function winsFor(s,seat){const w=s.winner;return w===seat||s.extra&&s.mode==='tandem'&&w===extraSeat(s.mode,seat).team||s.multi&&(w==='team'+teamOf(seat)||w==='raiders'&&seat!=='p0')}
export function positionValue(s,seat){
  if(s.phase==='finished')return s.winner==null?0:winsFor(s,seat)?WON:-WON;
  if(s.multi&&!s.multi.alive[seat])return -WON;
  let score=0;
  if(s.multi){
    for(const[at,p]of Object.entries(s.multi.board)){
      const sign=sameSide(s,seat,p.owner)?1:teamMode(s.mode)||s.mode==='juggernaut'?-1:-.55;
      score+=sign*VALUES[p.type];
      if(s.mode==='dominion'&&ZONES.includes(at))score+=sign*45;
    }
    if(s.mode==='juggernaut')score+=(seat==='p0'?1:-1)*s.multi.hp*14000;
    for(const[id,n]of Object.entries(s.multi.scores||{}))score+=(sameSide(s,seat,id)?1:-1)*n*(s.mode==='bounty'?160:110);
    for(const[id,reserve]of Object.entries(s.multi.reserves||{}))for(const[type,n]of Object.entries(reserve))score+=(sameSide(s,seat,id)?1:-.55)*VALUES[type]*n*.65;
    for(const[id,n]of Object.entries(s.multi.coins||{}))score+=(sameSide(s,seat,id)?1:-.55)*n*55;
    if(s.mode==='heist')for(const[key,flag]of Object.entries(s.multi.flags))if(flag.carrier){const carrier=s.multi.board[flag.carrier];if(carrier)score+=(sameSide(s,seat,carrier.owner)?1:-1)*(Number(key)===teamOf(carrier.owner)?0:180)}
  }else if(s.extra){
    for(const board of Object.keys(s.extra.boards))for(const[at,p]of Object.entries(extraPieces(s,board))){
      const owner=Object.keys(s.players).find(id=>{const info=extraSeat(s.mode,id);return info.board===board&&info.color===p.color}),sign=sameSide(s,seat,owner)?1:-1;
      score+=sign*VALUES[p.type];if(s.mode==='shrinking'&&ringOf(at)===s.extra.ring)score-=sign*VALUES[p.type]*(s.plies%12>=10?.9:.08);
      if(s.mode==='hill'&&p.type==='k'&&centerSquares.includes(at))score+=sign*100;
    }
    for(const[id,pocket]of Object.entries(s.extra.pockets||{}))for(const[type,n]of Object.entries(pocket))score+=(sameSide(s,seat,id)?1:-1)*VALUES[type]*n*.9;
    if(s.mode==='hill'&&s.extra.holding)score+=(s.extra.holding.seat===seat?1:-1)*180;
    if(s.mode==='missions'){const m=s.extra.missions[seat];score+=(m.arrived?120:0)+m.captures*90}
  }else for(const p of new Chess(s.fen).board().flat())if(p)score+=(p.color===seat?1:-1)*VALUES[p.type];
  return score;
}
function boardFor(s,seat){return s.multi?s.multi.board:s.extra?extraPieces(s,extraSeat(s.mode,seat).board):Object.fromEntries(new Chess(s.fen).board().flat().filter(Boolean).map(p=>[p.square,p]))}
function priority(s,seat,a,board){const p=board[a.from],q=board[a.to];return (a.san?.endsWith('#')?WON:0)+(q?VALUES[q.type]*10-(VALUES[p?.type]||0):0)+(a.promotion?VALUES[a.promotion]:0)+(a.san?.includes('+')?90:0)+(a.type==='freeze'?80:0)}
function ordered(s,seat,now,limit,onlyTactical=false){const board=boardFor(s,seat);return legalBotActions(s,seat,now).map(a=>({a,p:priority(s,seat,a,board)})).filter(({a,p})=>!onlyTactical||p>0||a.type==='drop'||s.mode==='hill'||s.mode==='missions').sort((a,b)=>b.p-a.p).slice(0,limit).map(x=>x.a)}
function nextActor(s,root){if(!s.extra)return s.turn;const own=extraSeat(s.mode,root);return extraActive(s).find(id=>extraSeat(s.mode,id).board===own.board)}
function forceActor(s,id){const out={...s,turn:id};if(s.multi)out.multi={...s.multi,cursor:s.multi.order?.indexOf(id)||0};return out}

/** Fixed node budgets, full rule transitions and worst-response scoring. */
export function tacticalChoice(s,seat,scored,level,now,random){
  if(!scored.length)return null;
  if(s.mode==='fog')return visibleChoice(scored,level,random);
  if(s.mode==='relay'){
    const normal=scored.map(c=>({...c,action:{...c.action,from:toChess(c.action.from),to:toChess(c.action.to)}})),color=teamOf(seat)?'b':'w';
    const a=chessSearch({...s,mode:'classic',multi:undefined,fen:s.multi.fen,plies:Math.floor(s.plies/2)},color,normal,level,random);
    return {...a,from:fromChess(a.from),to:fromChess(a.to)};
  }
  if(['classic','draft'].includes(s.mode))return chessSearch(s,seat,scored,level,random);
  if(s.mode==='powers'){
    const normal=scored.filter(c=>c.action.type==='move'),best=normal.length?chessSearch(s,seat,normal,level,random):null;
    scored=scored.filter(c=>c.action.type!=='move'||best&&c.action.from===best.from&&c.action.to===best.to);
  }
  if(s.mode==='chaos')scored=scored.slice().sort((a,b)=>b.score-a.score).slice(0,10);
  const view=botView(s,seat),base=positionValue(view,seat),limits={easy:100,medium:220,hard:380};let nodes=0;
  const step=(state,id,a)=>{nodes++;return simulateBotAction(state,id,a,now)};
  let roots=scored;
  // Mage portals can have hundreds of destinations; keep the best defensive spells too.
  if(scored.length>90)roots=[...scored].sort((a,b)=>b.score-a.score).slice(0,40);
  roots=roots.map(c=>{try{const next=step(view,seat,c.action);return {...c,next,value:positionValue(next,seat)}}catch{return null}}).filter(Boolean);
  const directWin=roots.filter(c=>c.value>=WON);if(directWin.length)return directWin[Math.floor(random()*directWin.length)].action;
  // Scan every hostile army, including enemies acting after a teammate. Moving a pawn
  // forward is never treated as a pawn attack: only legal captures are considered.
  for(const candidate of roots){
    const n=candidate.next;let worst=candidate.value;
    const enemies=n.extra?Object.keys(n.players).filter(id=>!sameSide(n,seat,id)&&extraSeat(n.mode,id).board===extraSeat(n.mode,seat).board):Object.keys(n.players).filter(id=>!sameSide(n,seat,id)&&(!n.multi||n.multi.alive[id]));
    for(const enemy of enemies){
      const state=n.multi?forceActor(n,enemy):n;
      for(const a of ordered(state,enemy,now,level==='easy'?2:4,true)){
        const reply=step(state,enemy,a);let v=positionValue(reply,seat);
        // Resolve immediate exchanges instead of rejecting a sound defended capture.
        if(v<worst&&reply.phase==='playing'&&sameSide(reply,seat,nextActor(reply,seat))){
          const actor=nextActor(reply,seat),recaptures=ordered(reply,actor,now,12,true).filter(r=>r.to===a.to);
          for(const r of recaptures.slice(0,2))v=Math.max(v,positionValue(step(reply,actor,r),seat));
        }
        worst=Math.min(worst,v);
      }
    }
    if(n.phase==='finished')worst=positionValue(n,seat);candidate.tactic=worst-base;candidate.rank=candidate.tactic+Math.max(-160,Math.min(160,candidate.score))*.2;
  }
  roots.sort((a,b)=>b.rank-a.rank);
  // Hard additionally examines quiet responses and its own best continuation.
  if(level==='hard')for(const candidate of roots.slice(0,3)){
    if(nodes>=limits.hard||candidate.next.phase!=='playing')break;
    const actor=nextActor(candidate.next,seat);if(!actor)continue;let response=sameSide(candidate.next,seat,actor)?-Infinity:Infinity;
    for(const a of ordered(candidate.next,actor,now,3,!!s.extra?.boards.A.pieces)){
      if(nodes>=limits.hard)break;const reply=step(candidate.next,actor,a);let best=positionValue(reply,seat),own=nextActor(reply,seat);
      if(reply.phase==='playing'&&sameSide(reply,seat,own)){const options=ordered(reply,own,now,4);let continuation=-Infinity;for(const r of options){if(nodes>=limits.hard)break;continuation=Math.max(continuation,positionValue(step(reply,own,r),seat))}if(Number.isFinite(continuation))best=continuation}
      response=sameSide(candidate.next,seat,actor)?Math.max(response,best):Math.min(response,best);
    }
    if(Number.isFinite(response))candidate.rank=Math.min(candidate.rank,response-base+Math.max(-160,Math.min(160,candidate.score))*.2);
  }
  roots.sort((a,b)=>b.rank-a.rank);const safe=roots.filter(c=>c.rank>=roots[0].rank-(level==='easy'?55:level==='medium'?14:4));
  const book=bookCandidates(s,seat,scored.map(c=>c.action),level),bestTactic=Math.max(...roots.map(c=>c.tactic)),bookSafe=roots.filter(c=>c.tactic>=bestTactic-35&&c.rank>=roots[0].rank-50&&book.some(a=>a.type===c.action.type&&a.from===c.action.from&&a.to===c.action.to));
  const pool=bookSafe.length?bookSafe:level==='easy'?safe.slice(0,5):safe;return pool[Math.min(pool.length-1,Math.floor(random()*pool.length))]?.action||scored[0].action;
}
function visibleChoice(scored,level,random){scored.sort((a,b)=>b.score-a.score);const pool=scored.filter(c=>c.score>=scored[0].score-(level==='easy'?35:level==='medium'?12:3));return pool[Math.floor(random()*pool.length)].action}
