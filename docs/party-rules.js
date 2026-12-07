import {Chess} from './vendor/chess.js';
import {multiMoves,validCell} from './multiplayer-rules.js';
import {PARTY_MODES,isParty,teamMode,sharedMode,teamOf,MARKET_COST,ZONES} from './party-modes.js?v=party-2';
export * from './party-modes.js?v=party-2';
const ids=['p0','p1','p2','p3'],same=(s,a,b)=>a===b||teamMode(s.mode)&&teamOf(a)===teamOf(b);
const xy=at=>String(at).split(',').map(Number),at=(x,y)=>x+','+y;
export const toChess=where=>{const[x,y]=xy(where);return String.fromCharCode(97+x-3)+(11-y)};
export const fromChess=where=>at(where.charCodeAt(0)-97+3,11-Number(where[1]));
export const partyLabel=(s,where)=>sharedMode(s.mode)?toChess(where):String.fromCharCode(97+xy(where)[0])+(14-xy(where)[1]);
const fail=message=>{throw Object.assign(new Error(message),{status:400})};
const home=(id,i,r)=>{const n=Number(id[1]);return n===0?[3+i,13-r]:n===1?[r,3+i]:n===2?[10-i,r]:[13-r,10-i]};
export const inHome=(id,where)=>{const[x,y]=xy(where);return Number.isInteger(x)&&Number.isInteger(y)&&validCell('four',x,y)&&(id==='p0'?y>=12:id==='p1'?x<=1:id==='p2'?y<=1:x>=12)};
function fromFen(fen){return Object.fromEntries(new Chess(fen).board().flat().filter(Boolean).map(p=>[fromChess(p.square),{owner:p.color==='w'?'p0':'p1',type:p.type}]))}
export function partyInitial(s){
 if(!isParty(s.mode))return s;const m=s.multi;
 if(sharedMode(s.mode)){const c=new Chess();m.board=fromFen(c.fen());if(s.mode==='relay'){m.fen=c.fen();m.baseFen=c.fen();m.moves=[]}}
 if(s.mode==='dominion'||s.mode==='bounty')m.scores=Object.fromEntries(ids.map(id=>[id,0]));
 if(s.mode==='bounty')newBounty(s);
 if(s.mode==='blackmarket')m.coins=Object.fromEntries(ids.map(id=>[id,4]));
 if(s.mode==='infection')m.reserves=Object.fromEntries(ids.map(id=>[id,{p:0,n:0,b:0,r:0,q:0}]));
 if(s.mode==='spellbound')m.effects=[];
 if(s.mode==='heist')m.flags={0:{home:'6,13',at:'6,13',carrier:null},1:{home:'0,6',at:'0,6',carrier:null}};
 if(s.mode==='teamdraft')m.armies=Object.fromEntries(ids.map(id=>[id,['r','n','b','q','b','n','r']]));
 if(s.mode==='shapeshift')for(const id of ids)m.board[at(...home(id,1,0))].shifter=true;
 return s;
}
export function canControl(s,id,p){return !!p&&(sharedMode(s.mode)?(s.mode!=='spellbound'||Number(id[1])<2)&&teamOf(id)===teamOf(p.owner):p.owner===id)}
export const mage=s=>s.mode==='spellbound'&&Number(s.turn[1])>=2;
function activeEffect(s,kind,where){return s.multi.effects?.some(e=>e.kind===kind&&e.to===where)}
function moveEffects(s,from,to){if(s.multi.effects)s.multi.effects=s.multi.effects.filter(e=>e.to!==to).map(e=>e.to===from?{...e,to}:e)}
function rawMoves(s,from){
 const p=s.multi.board[from];if(!p)return [];
 if(s.mode==='relay'){const c=new Chess(s.multi.fen);if(c.turn()!==(teamOf(p.owner)?'b':'w')){const parts=c.fen().split(' ');parts[1]=teamOf(p.owner)?'b':'w';parts[3]='-';c.load(parts.join(' '))}return c.moves({square:toChess(from),verbose:true}).map(m=>fromChess(m.to))}
 if(!sharedMode(s.mode))return multiMoves({...s,mode:teamMode(s.mode)?'teams':'four'},from);
 const board=s.multi.board,[x,y]=xy(from),out=[],add=(a,b)=>{if(a<3||a>10||b<3||b>10)return false;const target=board[at(a,b)];if(!target||!same(s,p.owner,target.owner))out.push(at(a,b));return !target};
 if(p.type==='p'){const d=teamOf(p.owner)?1:-1;for(const dx of [-1,1]){const to=at(x+dx,y+d);if(board[to]&&!same(s,p.owner,board[to].owner))add(x+dx,y+d)}if(y+d>=3&&y+d<=10&&!board[at(x,y+d)]){out.push(at(x,y+d));if(y===(d===1?4:9)&&!board[at(x,y+2*d)])out.push(at(x,y+2*d))}}
 else if(p.type==='n')for(const[a,b]of [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]])add(x+a,y+b);
 else if(p.type==='k'){for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)if(a||b)add(x+a,y+b)}
 else for(const[a,b]of p.type==='r'?[[1,0],[-1,0],[0,1],[0,-1]]:p.type==='b'?[[1,1],[1,-1],[-1,1],[-1,-1]]:[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]])for(let n=1;n<8;n++)if(!add(x+a*n,y+b*n))break;
 return out;
}
export function partyMoves(s,from){
 if(s.multi.fog)return s.multi.legal?.[from]||[];
 if(activeEffect(s,'freeze',from))return [];
 return rawMoves(s,from).filter(to=>!activeEffect(s,'shield',to));
}
function end(s,winner,reason){s.phase='finished';s.winner=winner;s.ended=winner===null?'Remis: '+reason:(String(winner).startsWith('team')?(winner==='team0'?'Team Rot':'Team Blau'):s.players[winner])+' gewinnt durch '+reason+'.'}
function remove(s,id){s.multi.alive[id]=false;for(const[k,p]of Object.entries(s.multi.board))if(p.owner===id)delete s.multi.board[k]}
function lose(s,id,reason){
 const all=sharedMode(s.mode)||s.mode==='linkedkings'?ids.filter(p=>teamOf(p)===teamOf(id)):[id];for(const p of all)remove(s,p);
 s.actions.push({special:`${s.players[id]} scheidet aus: ${reason}.`});
 if(s.mode==='heist')for(const flag of Object.values(s.multi.flags))if(flag.carrier&&!s.multi.board[flag.carrier]){flag.at=flag.carrier;flag.carrier=null}
}
function winning(s){
 const alive=ids.filter(id=>s.multi.alive[id]);if(!alive.length){end(s,null,'Keine Armee übrig.');return true}
 const teams=[...new Set(alive.map(teamOf))];if(teamMode(s.mode)&&teams.length===1){end(s,'team'+teams[0],'Teamsieg');return true}
 if(!teamMode(s.mode)&&alive.length===1){end(s,alive[0],'den letzten König');return true}return false;
}
function turn(s){
 const current=ids.indexOf(s.turn);for(let n=1;n<=4;n++){const id=ids[(current+n)%4];if(!s.multi.alive[id])continue;
  if(s.mode==='spellbound'&&Number(id[1])>=2){s.multi.effects=s.multi.effects.filter(e=>e.by!==id);s.turn=id;return}
  if(Object.keys(s.multi.board).some(from=>canControl(s,id,s.multi.board[from])&&partyMoves(s,from).length)||partyOptions(s,id).length){s.turn=id;
   if(s.mode==='dominion'){const score=ZONES.filter(where=>s.multi.board[where]?.owner===id&&s.multi.board[where].zoneSince<=s.plies-3).length;s.multi.scores[id]+=score;if(score)s.actions.push({special:`${s.players[id]} erhält ${score} Gebietspunkt${score===1?'':'e'}.`});if(s.multi.scores[id]>=12)end(s,id,'zwölf Gebietspunkte')}
   return;
  }
 }end(s,null,'Keine Armee kann mehr ziehen.');
}
function newBounty(s){const choices=Object.entries(s.multi.board).filter(([,p])=>p.type!=='k');if(!choices.length){s.multi.bounty=null;return}const bytes=crypto.getRandomValues(new Uint32Array(1));s.multi.bounty={at:choices[bytes[0]%choices.length][0],refreshAt:s.plies+8,reward:3}}
export function partyOptions(s,id){
 if(!isParty(s.mode)||s.phase!=='playing'||!s.multi.alive[id])return [];
 const b=s.multi.board,options=[];
 if(s.mode==='spellbound'&&Number(id[1])>=2){
  for(const[to,p]of Object.entries(b))if(p.type!=='k')options.push({type:same(s,id,p.owner)?'shield':'freeze',to});
  const empty=[];for(let x=3;x<=10;x++)for(let y=3;y<=10;y++)if(!b[at(x,y)])empty.push(at(x,y));
  for(const[from,p]of Object.entries(b))if(same(s,id,p.owner)&&!['k','p'].includes(p.type))for(const to of empty)options.push({type:'portal',from,to});
  return [...options,{type:'pass'}];
 }
 if(s.mode==='infection'||s.mode==='blackmarket')for(const piece of Object.keys(MARKET_COST))if(s.mode==='infection'?s.multi.reserves[id][piece]>0:s.multi.coins[id]>=MARKET_COST[piece])for(let x=0;x<14;x++)for(let y=0;y<14;y++){const to=at(x,y);if(inHome(id,to)&&!b[to]&&(piece!=='p'||(id==='p0'?y!==13:id==='p1'?x!==0:id==='p2'?y!==0:x!==13)))options.push({type:s.mode==='infection'?'deploy':'buy',piece,to})}
 return options;
}
function relayMove(s,a){
 const m=s.multi,c=new Chess(m.baseFen);for(const move of m.moves)c.move(move);let move;try{move=c.move({from:toChess(a.from),to:toChess(a.to),promotion:'q'})}catch{fail('Dieser Zug ist nicht möglich.')}
 m.moves.push(move.san);m.fen=c.fen();m.board=fromFen(m.fen);
 if(c.isCheckmate())end(s,'team'+teamOf(s.turn),'Schachmatt');else if(c.isDraw())end(s,null,'Remisstellung.');
 return {san:move.san,capture:!!move.captured,...(move.flags.includes('k')||move.flags.includes('q')?{rookFrom:fromChess((move.flags.includes('k')?'h':'a')+move.from[1]),rookTo:fromChess((move.flags.includes('k')?'f':'d')+move.from[1])}:{})};
}
export function applyParty(s,id,a,eventId,now){
 if(s.phase!=='playing')fail('Die Partie ist nicht gestartet oder bereits beendet.');if(!s.multi.alive[id])fail('Deine Armee ist ausgeschieden.');
 if(a?.type==='resign'){lose(s,id,'Aufgabe');if(!winning(s)&&id===s.turn)turn(s);s.turnStartedAt=now;s.lastEvent={id:eventId,type:'resign',color:id};return}
 if(s.turn!==id)throw Object.assign(new Error('Eine andere Person ist am Zug.'),{status:409});
 const m=s.multi,b=m.board;let event={id:eventId,type:a?.type,color:id,from:a?.from,to:a?.to};
 if(a?.type==='move'){
  const p=b[a.from];if(!canControl(s,id,p)||!partyMoves(s,a.from).includes(a.to))fail('Dieser Zug ist nicht möglich.');
  const victim=b[a.to];event.capture=!!victim;
  if(s.mode==='relay')Object.assign(event,relayMove(s,a));else{
   if(s.mode==='bounty'&&m.bounty?.at===a.to&&victim){m.scores[id]+=3;m.bounty=null;if(m.scores[id]>=12)end(s,id,'zwölf Jagdpunkte')}
   if(s.mode==='bounty'&&m.bounty?.at===a.from)m.bounty.at=a.to;
   if(s.mode==='heist')for(const flag of Object.values(m.flags)){if(flag.carrier===a.to){flag.carrier=null;flag.at=a.to}if(flag.carrier===a.from){flag.carrier=a.to;flag.at=a.to}}
   moveEffects(s,a.from,a.to);delete b[a.from];b[a.to]={...p};
   if(s.mode==='infection'&&victim&&victim.type!=='k')m.reserves[id][victim.promoted?'p':victim.type]++;
   if(s.mode==='blackmarket'&&victim)m.coins[id]+=MARKET_COST[victim.type]||0;
   if(s.mode==='shapeshift'&&p.shifter&&victim)b[a.to].type=victim.type==='k'?'q':victim.type;
   if(s.mode==='dominion'){delete b[a.to].zoneSince;if(ZONES.includes(a.to))b[a.to].zoneSince=s.plies}
   const[x,y]=xy(a.to),[dx,dy]=[[0,-1],[1,0],[0,1],[-1,0]][Number(p.owner[1])];
   if(b[a.to].type==='p'&&(sharedMode(s.mode)?y===(teamOf(p.owner)?10:3):!validCell('four',x+dx,y+dy))){b[a.to].type='q';b[a.to].promoted=true}
   if(s.mode==='teamatomic'&&victim){event.explosion=[];const gone=[];for(let ax=x-1;ax<=x+1;ax++)for(let ay=y-1;ay<=y+1;ay++){const q=at(ax,ay);if(!validCell('four',ax,ay))continue;event.explosion.push(q);if(q===a.to||b[q]?.type!=='p'){if(b[q]?.type==='k')gone.push(b[q].owner);delete b[q]}}if(victim.type==='k')gone.push(victim.owner);for(const owner of new Set(gone))lose(s,owner,'Königsexplosion')}
   else if(victim?.type==='k')lose(s,victim.owner,'König geschlagen');
   if(s.mode==='heist'){
    for(const[key,flag]of Object.entries(m.flags))if(!flag.carrier&&flag.at===a.to){if(Number(key)===teamOf(id)){if(flag.at!==flag.home)flag.at=flag.home}else flag.carrier=a.to}
    const enemy=m.flags[1-teamOf(id)],own=m.flags[teamOf(id)];if(enemy.carrier===a.to&&ids.some(seat=>teamOf(seat)===teamOf(id)&&inHome(seat,a.to))&&!own.carrier&&own.at===own.home)end(s,'team'+teamOf(id),'das erbeutete Relikt');
   }
  }
 }else{
  const option=partyOptions(s,id).find(o=>o.type===a?.type&&o.from===a?.from&&o.to===a?.to&&o.piece===a?.piece);if(!option)fail('Diese Aktion ist nicht verfügbar.');
  if(['shield','freeze'].includes(a.type)){m.effects=m.effects.filter(e=>e.kind!==a.type||e.to!==a.to);m.effects.push({kind:a.type,to:a.to,by:id})}
  if(a.type==='portal'){moveEffects(s,a.from,a.to);b[a.to]={...b[a.from]};delete b[a.from]}
  if(a.type==='buy'||a.type==='deploy'){b[a.to]={type:a.piece,owner:id};if(a.type==='buy')m.coins[id]-=MARKET_COST[a.piece];else m.reserves[id][a.piece]--;event.type='drop'}
 }
 s.plies++;s.actions.push({color:id,san:event.san||(a.type==='move'?`${partyLabel(s,a.from)} ${event.capture?'×':'–'} ${partyLabel(s,a.to)}`:a.type==='pass'?'setzt aus':`${{shield:'Schutz',freeze:'Frost',portal:'Portal',buy:'Kauf',deploy:'Reserve'}[a.type]} ${a.piece?a.piece.toUpperCase()+' ':''}${a.to?partyLabel(s,a.to):''}`)});s.actions=s.actions.slice(-120);s.lastEvent=event;
 if(s.mode==='bounty'&&(!m.bounty||!b[m.bounty.at]||m.bounty.refreshAt<=s.plies))newBounty(s);
 if(s.phase==='playing'&&!winning(s))turn(s);s.turnStartedAt=now;if(s.phase==='playing'&&s.plies>=1200)end(s,null,'Zuglimit erreicht.');
}
export function settleParty(s,now){
 if(s.phase!=='playing'||s.turnStartedAt===null)return false;let elapsed=Math.max(0,now-s.turnStartedAt)/1000,changed=false;
 while(s.phase==='playing'&&elapsed>=s.clocks[s.turn]){elapsed-=s.clocks[s.turn];s.clocks[s.turn]=0;lose(s,s.turn,'Zeit abgelaufen');changed=true;if(!winning(s))turn(s)}
 if(s.phase==='playing')s.clocks[s.turn]=Math.max(0,s.clocks[s.turn]-elapsed);s.turnStartedAt=now;if(changed)s.lastEvent={id:crypto.randomUUID(),type:'timeout'};return changed;
}
export function configureArmy(s,id,army){
 if(s.mode!=='teamdraft'||!s.lobby||s.phase!=='waiting'||s.roomVote)fail('Armeen können nur in der Team-Draft-Lobby geändert werden.');
 if(!Array.isArray(army)||army.length!==7||army.some(p=>!['-','n','b','r','q'].includes(p)))fail('Wähle sieben gültige Offiziersplätze.');
 const partner=ids.find(p=>p!==id&&teamOf(p)===teamOf(id)),cost=a=>a.reduce((n,p)=>n+(MARKET_COST[p]||0),0);if(cost(army)+cost(s.multi.armies[partner])>62)fail('Euer gemeinsames Budget beträgt 62 Punkte.');
 s.multi.armies[id]=[...army];const lineup=[...army];lineup.splice(4,0,'k');for(let i=0;i<8;i++){const where=at(...home(id,i,0));delete s.multi.board[where];if(lineup[i]!=='-')s.multi.board[where]={owner:id,type:lineup[i]}}s.roomReady=Object.keys(s.bots||{});
}
export function partyVision(s,id){
 const visible=new Set();for(const[from,p]of Object.entries(s.multi.board))if(same(s,id,p.owner)){
  visible.add(from);for(const to of rawMoves(s,from))visible.add(to);const[x,y]=xy(from);for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)if(validCell('four',x+dx,y+dy))visible.add(at(x+dx,y+dy));
 }return visible;
}
export function publicParty(s,id){
 if(s.mode!=='fogteams'||s.phase==='finished'||s.lobby)return {multi:s.multi,actions:s.actions,lastEvent:s.lastEvent};
 const visible=partyVision(s,id),legal=Object.fromEntries(Object.entries(s.multi.board).filter(([,p])=>p.owner===id).map(([from])=>[from,partyMoves(s,from)]));
 return {multi:{...s.multi,board:Object.fromEntries(Object.entries(s.multi.board).filter(([at])=>visible.has(at))),visible:[...visible],fog:true,legal},actions:[],lastEvent:s.lastEvent?.color&&same(s,id,s.lastEvent.color)?s.lastEvent:null};
}
