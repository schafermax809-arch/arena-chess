import {multiMoves} from '../../docs/multiplayer-rules.js';
import {canControl,partyOptions,publicParty,fromChess} from '../../docs/party-rules.js';
import {teamMode,teamOf,sharedMode,MARKET_COST,ZONES} from '../../docs/party-modes.js';
import {Chess} from '../../docs/vendor/chess.js';
const values={p:100,n:320,b:330,r:500,q:900,k:30000},distance=(a,b)=>{const[x,y]=a.split(',').map(Number),[u,v]=b.split(',').map(Number);return Math.abs(x-u)+Math.abs(y-v)};
export function partyBot(s,id,level,random){
 const view=s.mode==='fogteams'?{...s,...publicParty(s,id),you:id}:s,board=view.multi.board,same=p=>p&&(p.owner===id||teamMode(s.mode)&&teamOf(p.owner)===teamOf(id)),danger=new Set();
 const relay=s.mode==='relay'?new Chess(s.multi.fen).moves({verbose:true}):null;
 if(relay){const fen=s.multi.fen.split(' ');fen[1]=fen[1]==='w'?'b':'w';fen[3]='-';for(const move of new Chess(fen.join(' ')).moves({verbose:true}))danger.add(fromChess(move.to))}
 else for(const[from,p]of Object.entries(board))if(!same(p))for(const to of multiMoves({...view,multi:{...view.multi,fog:false}},from))danger.add(to);
 const actions=relay?relay.map(m=>({type:'move',from:fromChess(m.from),to:fromChess(m.to)})):Object.entries(board).filter(([,p])=>canControl(s,id,p)).flatMap(([from])=>multiMoves(view,from).map(to=>({type:'move',from,to}))).concat(partyOptions(s,id));
 const scored=actions.map(action=>{
  const {from,to,type}=action,p=board[from],victim=board[to],center=to?13-to.split(',').map(Number).reduce((a,b)=>a+Math.abs(b-6.5),0):0;let score=0;
  if(type==='move'){
   score=(victim?values[victim.type]:0)+center*(p.type==='k'?-3:5);
   const coords=from.split(',').map(Number),seat=Number(p.owner[1]);const home=sharedMode(s.mode)?coords[1]===(teamOf(p.owner)?3:10):seat===0?coords[1]===13:seat===1?coords[0]===0:seat===2?coords[1]===0:coords[0]===13;
   if(s.plies<24){if(home&&['n','b'].includes(p.type))score+=50;if(p.type==='p')score+=16-Math.floor(s.plies/4)*4;if(p.type==='q')score-=25;if(p.type==='k')score-=45}
   if(level!=='easy'){if(danger.has(to))score-=values[p.type]*.95;if(danger.has(from))score+=values[p.type]*.4}
   if(s.mode==='teamatomic'&&victim){score=0;for(const[where,q]of Object.entries(board)){const[x,y]=where.split(',').map(Number),[a,b]=to.split(',').map(Number);if(where===from)continue;if(Math.max(Math.abs(x-a),Math.abs(y-b))<=1&&(where===to||q.type!=='p'))score+=(same(q)?-1:1)*values[q.type]}score-=values[p.type]}
   if(s.mode==='dominion'){score+=25*(distance(from,'6,6')-distance(to,'6,6'));if(ZONES.includes(to))score+=180+view.multi.scores[id]*12;if(ZONES.includes(from)&&!ZONES.includes(to))score-=200}
   if(s.mode==='bounty'&&s.multi.bounty?.at===to)score+=1100;
   if(s.mode==='infection'&&victim&&victim.type!=='k')score+=values[victim.type]*.6;
   if(s.mode==='blackmarket'&&victim)score+=(MARKET_COST[victim.type]||0)*75;
   if(s.mode==='shapeshift'&&p.shifter&&victim)score+=values[victim.type]-values[p.type]+100;
   if(s.mode==='heist'){const flags=s.multi.flags,enemy=flags[1-teamOf(id)],own=flags[teamOf(id)],goal=enemy.carrier===from?(id==='p0'?'6,12':id==='p1'?'1,6':id==='p2'?'6,1':'12,6'):enemy.carrier?own.at:enemy.at;score+=(distance(from,goal)-distance(to,goal))*75;if(to===enemy.at&&!enemy.carrier)score+=400;if(enemy.carrier===from&&distance(to,goal)<2)score+=1000;if(to===own.at&&own.at!==own.home)score+=700}
   if(relay){const m=relay.find(m=>fromChess(m.from)===from&&fromChess(m.to)===to);if(m.san.endsWith('#'))score+=100000;else if(m.san.includes('+'))score+=45;if(m.flags.includes('k')||m.flags.includes('q'))score+=65}
  }else if(type==='shield')score=danger.has(to)?values[victim.type]*.8:5;
  else if(type==='freeze')score=values[victim.type]*.1+(multiMoves(s,to).some(at=>same(board[at])&&board[at].type==='k')?2000:0);
  else if(type==='portal')score=center*5+(p.type==='n'?40:5)+(danger.has(from)?values[p.type]*.5:0)-(danger.has(to)?values[p.type]:0);
  else if(type==='buy'||type==='deploy')score=values[action.piece]*(type==='deploy'?.6:.15)+center*3-(danger.has(to)?values[action.piece]:0);
  else score=-10;
  return {action,score};
 });
 scored.sort((a,b)=>b.score-a.score);if(!scored.length)return null;const slack=level==='easy'?100:level==='medium'?15:3,pool=level==='easy'?scored.slice(0,Math.min(7,scored.length)):scored.filter(c=>c.score>=scored[0].score-slack);return pool[Math.min(pool.length-1,Math.floor(random()*pool.length))].action;
}
