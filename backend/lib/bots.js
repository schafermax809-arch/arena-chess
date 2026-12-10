import {Chess,portalMoves,PORTAL_LAYOUTS,powerPosition,swapPosition,visibleSquares} from './rules.js';
import {multiMoves,friendly} from '../../docs/multiplayer-rules.js';
import {extraLegal,extraActive,extraSeat,extraPieces,extraOutcome,ringOf,centerSquares} from '../../docs/extra-rules.js';
import {isThreeBoard,threeGeometry,threeStep} from '../../docs/three-rules.js';
import {isHex,hexRotate} from '../../docs/hex-rules.js';
import {readyPower} from '../../docs/abilities.js';
import {BOT_LEVELS} from '../../docs/bot-config.js';
import {openingScore,multiOpeningScore} from './bot-opening.js';
import {isParty} from '../../docs/party-modes.js';
import {partyCandidates} from './party-bots.js';
import {tacticalChoice,BOT_VERSION} from './bot-tactics.js';
export {BOT_VERSION} from './bot-tactics.js';

const value={p:100,n:320,b:330,r:500,q:900,k:20000},other=c=>c==='w'?'b':'w';
const coords=at=>[at.charCodeAt(0)-97,Number(at[1])-1],square=(x,y)=>String.fromCharCode(97+x)+(y+1);
const centers=new Map(threeGeometry().cells.map(c=>[c.at,c.center]));
const piecesOf=c=>Object.fromEntries(c.board().flat().filter(Boolean).map(p=>[p.square,{type:p.type,color:p.color}]));
const orth=[[1,0],[-1,0],[0,1],[0,-1]],diag=[[1,1],[1,-1],[-1,1],[-1,-1]],knights=[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];

/** Pseudo attacks include defended pieces. They are evaluation only; shared rules validate every action. */
function attacks(board,at){
  const p=board[at],[x,y]=coords(at),out=[];
  const add=(a,b)=>{if(a<0||a>7||b<0||b>7)return false;const to=square(a,b);out.push(to);return !board[to]};
  if(p.type==='p')for(const dx of [-1,1])add(x+dx,y+(p.color==='w'?1:-1));
  else if(p.type==='n')for(const[a,b]of knights)add(x+a,y+b);
  else if(p.type==='k')for(const[a,b]of [...orth,...diag])add(x+a,y+b);
  else for(const[a,b]of p.type==='r'?orth:p.type==='b'?diag:[...orth,...diag])for(let n=1;n<8;n++)if(!add(x+a*n,y+b*n))break;
  return out;
}
function maps(board,color){const own=new Set(),enemy=new Set();for(const at of Object.keys(board))for(const to of attacks(board,at))(board[at].color===color?own:enemy).add(to);return {own,enemy}}
function position(at,type,color,mode){const[x,y]=coords(at),center=7-Math.abs(x-3.5)-Math.abs(y-3.5),progress=color==='w'?y:7-y;return center*(type==='k'?(mode==='hill'?14:-3):type==='n'?6:3)+(type==='p'?progress*5:0)}
function choose(scored,level,random){
  scored.sort((a,b)=>b.score-a.score);if(!scored.length)return null;
  if(level==='easy'){const pool=scored.slice(0,Math.min(random()<.22?14:5,scored.length));return pool[Math.min(pool.length-1,Math.floor(random()*pool.length))].action}
  const slack=level==='hard'?2:14,pool=scored.filter(c=>c.score>=scored[0].score-slack);return pool[Math.min(pool.length-1,Math.floor(random()*pool.length))].action;
}

function multiAttacks(s,seat){
  const out=new Set();for(const[from,p]of Object.entries(s.multi.board)){
    if(friendly(s.mode,p.owner,seat))continue;
    if(p.type!=='p'){for(const to of multiMoves(s,from))out.add(to);continue}
    const pos=from.split(',').map(Number);
    if(isThreeBoard(s)){const h=p.heading||(pos[0]%2===0?[-1,0]:[0,-1]),side=[-h[1],h[0]];for(const sign of [-1,1])for(const step of threeStep(from,h[0]+side[0]*sign,h[1]+side[1]*sign))out.add(step.to)}
    else if(isHex(s)){for(const dir of [[-1,0],[1,-1]]){const[a,b]=hexRotate(...dir,Number(p.owner[1]));out.add(`${pos[0]+a},${pos[1]+b}`)}}
    else {const[dx,dy]=[[0,-1],[1,0],[0,1],[-1,0]][Number(p.owner[1])];for(const sign of [-1,1])out.add(`${pos[0]+dx+(dy?sign:0)},${pos[1]+dy+(dx?sign:0)}`)}
  }return out;
}
function multiBot(s,seat,level,random){
  const board=s.multi.board,danger=multiAttacks(s,seat),scored=[];
  for(const[from,p]of Object.entries(board))if(p.owner===seat)for(const to of multiMoves(s,from)){
    const target=board[to],center=isThreeBoard(s)?(()=>{const[x,y]=centers.get(to);return 8-Math.hypot(x-500,y-485)/55})():isHex(s)?7-Math.max(...to.split(',').map(Number).map(Math.abs)):13-to.split(',').map(Number).reduce((n,x)=>n+Math.abs(x-6.5),0);
    let score=(target?value[target.type]:0)*(target?.type==='k'?3:1)+center*(p.type==='k'?-2:4)+multiOpeningScore(s,seat,from,to);
    if(level!=='easy'){if(danger.has(to))score-=value[p.type]*.95;if(danger.has(from))score+=value[p.type]*.35}
    if(s.lastEvent?.color===seat&&s.lastEvent.from===to)score-=25;
    scored.push({action:{type:'move',from,to},score});
  }
  if(level==='hard')for(const candidate of scored.sort((a,b)=>b.score-a.score).slice(0,4)){
    const {from,to}=candidate.action,p=board[from],next={...s,multi:{...s.multi,board:{...board,[to]:p}}};delete next.multi.board[from];
    if(multiAttacks(next,seat).has(to))candidate.score-=value[p.type]*.6;
    if(p.type!=='k'){const threats=multiMoves(next,to).map(at=>next.multi.board[at]).filter(q=>q&&!friendly(s.mode,q.owner,seat)).map(q=>value[q.type]).sort((a,b)=>b-a);candidate.score+=(threats[1]||0)*.18}
  }
  return scored;
}

function evaluate(s,seat,action,board,after,color,level){
  const p=['drop','recall'].includes(action.type)?{type:action.piece,color}:board[action.from],target=board[action.to],dest=action.exit||action.to;
  let score=target?.color!==color&&target?value[target.type]:0;
  if(action.promotion)score+=value[action.promotion]-value.p;
  if(s.mode==='atomic'){
    const material=pieces=>Object.values(pieces).reduce((total,q)=>total+(q.color===color?1:-1)*value[q.type],0);
    score=material(after)-material(board);
    if(!Object.values(after).some(q=>q.type==='k'&&q.color!==color))score+=100000;
  }
  score+=position(dest,p.type,color,s.mode)-(action.from?position(action.from,p.type,color,s.mode):0);
  score+=position(dest,p.type,color,s.mode)*.6;
  score+=openingScore(s,seat,action,board,color);
  if(s.plies<12){if(p.type==='p'&&'de'.includes(dest[0]))score+=12;if(['b','n'].includes(p.type)&&action.from?.[1]===(color==='w'?'1':'8'))score+=8;if(p.type==='k'&&action.from&&Math.abs(coords(action.from)[0]-coords(dest)[0])===2)score+=35}
  if(action.type==='drop')score+=15;
  if(level==='easy')return score;
  const {own,enemy}=maps(after,color),unsafe=enemy.has(dest),moving=after[dest];
  if(unsafe&&moving)score-=value[moving.type]*(own.has(dest)?.65:1.05);
  if(s.mode==='shrinking'){
    const until=12-s.plies%12;for(const[at,q]of Object.entries(after))if(ringOf(at)===s.extra.ring)score+=(q.color===color?-1:1)*value[q.type]*(until<=2?.9:.16);
  }
  if(s.mode==='hill'&&p.type==='k'&&centerSquares.includes(action.to))score+=unsafe?-1000:350;
  if(s.mode==='hill'&&s.extra.holding?.seat!==seat&&s.extra.holding&&attacks(after,action.to).includes(s.extra.holding.square))score+=1500;
  if(s.mode==='missions'){
    const m=s.extra.missions[seat];if(!m.arrived&&p.type===m.piece)score+=action.to===m.target?350:8*(Math.abs(coords(action.from)[0]-coords(m.target)[0])+Math.abs(coords(action.from)[1]-coords(m.target)[1])-Math.abs(coords(action.to)[0]-coords(m.target)[0])-Math.abs(coords(action.to)[1]-coords(m.target)[1]));if(m.arrived&&m.captures===1&&target?.color!==color&&target)score+=5000;
  }
  if(level==='hard'){
    let loss=0;for(const[at,q]of Object.entries(after))if(q.color===color&&enemy.has(at))loss=Math.max(loss,value[q.type]*(own.has(at)?.4:.75));score-=loss*.65;
    if(moving){const threats=attacks(after,dest).map(at=>after[at]).filter(q=>q&&q.color!==color).map(q=>value[q.type]).sort((a,b)=>b-a);score+=(threats[1]||0)*.16}
  }
  return score;
}
function afterMove(board,action,color){const next={...board};if(action.from)delete next[action.from];next[action.to]={type:action.promotion||action.piece||board[action.from]?.type,color};if(board[action.from]?.type==='p'&&!board[action.to]&&action.from[0]!==action.to[0])delete next[action.to[0]+action.from[1]];if(board[action.from]?.type==='k'&&Math.abs(coords(action.from)[0]-coords(action.to)[0])===2){const rank=action.from[1],side=action.to[0]==='g';next[(side?'f':'d')+rank]=next[(side?'h':'a')+rank];delete next[(side?'h':'a')+rank]}return next}

function powerOptions(s,c,color){
  const board=piecesOf(c),own=Object.keys(board).filter(at=>board[at].color===color),out=[],back=color==='w'?'1':'8',rank=color==='w'?'3':'6';
  const add=(action,priority)=>out.push({action,priority});
  if(readyPower(s.abilities[color],'recall'))for(const piece of ['r','b','n'].filter(p=>s.captured[color].includes(p)))for(const file of 'decfabgh')if(!board[file+back])add({type:'recall',piece,to:file+back},value[piece]-120);
  if(readyPower(s.abilities[color],'advance'))for(const from of own.filter(at=>board[at].type==='p')){const to=from[0]+(Number(from[1])+(color==='w'?3:-3));if(/^[a-h][1-8]$/.test(to)&&!board[to])add({type:'advance',from,to},35+position(to,'p',color,s.mode)-position(from,'p',color,s.mode))}
  const officers=own.filter(at=>!['p','k'].includes(board[at].type));
  if(readyPower(s.abilities[color],'teleport'))for(const from of officers.filter(at=>at[1]===back).slice(0,3))for(const file of ['c','f'])if(!board[file+rank])add({type:'teleport',from,to:file+rank},15+position(file+rank,board[from].type,color,s.mode)-position(from,board[from].type,color,s.mode));
  if(readyPower(s.abilities[color],'swap'))for(const from of officers.filter(at=>board[at].type==='n'))for(const to of officers.filter(at=>at!==from&&at[1]!==back).slice(0,2))add({type:'swap',from,to},10);
  return out.sort((a,b)=>b.priority-a.priority).slice(0,3).flatMap(({action})=>{const fen=action.type==='swap'?swapPosition(c,action.from,action.to):powerPosition(c,action.type,action.from,action.to,action.piece);return fen?[{action,after:piecesOf(new Chess(fen))}]:[]});
}

/** Rule-aware tactical search and position-matched openings. Not Elo rated. */
export function chooseBotAction(s,seat,now,{random=Math.random,fast=false}={}){
  const level=s.bots?.[seat]?.level||'medium';
  if(s.phase==='drafting'&&s.mode==='draft'&&!s.draft[seat])return {type:'draft',army:level==='easy'?['n','b','r','q','n','b','r']:level==='hard'?['r','n','b','q','b','n','r']:['b','n','r','q','n','r','b']};
  if(s.phase!=='playing')return null;
  if(isParty(s.mode)){const scored=partyCandidates(s,seat,level);return fast?choose(scored,level,random):tacticalChoice(s,seat,scored,level,now,random)}
  if(s.multi){const scored=multiBot(s,seat,level,random);return fast?choose(scored,level,random):tacticalChoice(s,seat,scored,level,now,random)}
  let actions,board,color,c;
  if(s.extra){const info=extraSeat(s.mode,seat);color=info.color;board=extraPieces(s,info.board);actions=extraLegal(s,seat,now)}
  else {color=seat;c=new Chess(s.fen);board=piecesOf(c);actions=s.mode==='chaos'?portalMoves(c,PORTAL_LAYOUTS[s.portalIndex]).map(m=>({...m,type:'move'})):c.moves({verbose:true}).map(m=>({type:'move',from:m.from,to:m.to,...(m.promotion?{promotion:m.promotion}:{}),san:m.san}));}
  let visible=null;if(s.mode==='fog'){visible=new Set([...visibleSquares(c,color),...(s.revealed[color]||[])]);board=Object.fromEntries(Object.entries(board).filter(([at])=>visible.has(at)));const to=color==='w'?'d5':'d4';if(level!=='easy'&&s.scouts[color]&&s.plies>=4&&!visible.has(to))return {type:'scan',to}}
  const scored=actions.map(action=>{
    const after=s.extra?.boards.A.pieces?extraOutcome(board,action,s.mode,s.extra.ring).pieces:s.mode==='chaos'&&action.transported?piecesOf(new Chess(action.fen)):afterMove(board,action,color);
    if(visible)for(const at of Object.keys(after))if(after[at].color!==color&&!visible.has(at))delete after[at];
    let score=evaluate(s,seat,action,board,after,color,level);if(s.mode!=='fog'){if(action.san?.endsWith('#'))score+=100000;else if(action.san?.includes('+'))score+=level==='hard'?40:15;}if(s.mode==='chaos'&&action.transported)score+=12;
    if(s.actions.slice(-4).some(a=>a.color===seat&&a.from===action.to&&a.to===action.from))score-=30;
    const {san,fen,transported,exit,captured,flags,piece,...clean}=action;return {action:{...clean,...(action.type==='drop'?{piece}: {})},score};
  });
  if(s.mode==='powers'&&level!=='easy')for(const option of powerOptions(s,c,color))scored.push({action:option.action,score:evaluate(s,seat,option.action,board,option.after,color,level)+(option.action.type==='recall'?value[option.action.piece]*.65-60:-15)});
  return fast?choose(scored,level,random):tacticalChoice(s,seat,scored,level,now,random);
}
export function activeBotSeats(s){if(s.phase==='drafting')return Object.keys(s.bots||{}).filter(id=>!s.draft[id]);if(s.phase!=='playing')return [];return (s.extra?extraActive(s):[s.turn]).filter(id=>s.bots?.[id])}
export function syncBotTimers(s,now){
  if(!Object.keys(s.bots||{}).length)return;s.botTimers||={};const active=activeBotSeats(s);
  for(const id of Object.keys(s.botTimers))if(!active.includes(id))delete s.botTimers[id];
  for(const id of active)if(!s.botTimers[id])s.botTimers[id]=now+(s.phase==='drafting'?0:BOT_LEVELS[s.bots[id].level].delay);
}
