import {Chess} from './rules.js';
import {bookCandidates} from './opening-book.js';
// Isolate the vendored chess.js move-core adapter here. It uses exactly the same
// legal generator as Chess.moves(), without constructing SAN/FEN for every node.
const square=n=>String.fromCharCode(97+(n&15))+(8-(n>>4));
export const coreAction=m=>({type:'move',from:square(m.from),to:square(m.to),...(m.promotion?{promotion:m.promotion}:{})});
const values={p:100,n:320,b:330,r:500,q:900,k:0},MATE=1000000,ABORT=Symbol('budget');
export function coreLegal(fen){return new Chess(fen)._moves().map(coreAction)}
function evaluation(c){
  let total=0;for(let i=0;i<128;i++){if(i&0x88){i+=7;continue}const p=c._board[i];if(!p)continue;
    const x=i&15,y=7-(i>>4),center=7-Math.abs(x-3.5)-Math.abs(y-3.5),progress=p.color==='w'?y:7-y;
    const positional=p.type==='p'?progress*5+center*2:p.type==='n'?center*8:p.type==='b'?center*4:p.type==='k'?-center*3:0;
    total+=(p.color==='w'?1:-1)*(values[p.type]+positional);
  }return total*(c.turn()==='w'?1:-1);
}
const order=m=>(m.captured?10000+values[m.captured]*10-values[m.piece]:0)+(m.promotion?8000+values[m.promotion]:0);
export function chessSearch(s,seat,scored,level,random,{nodeBudget}={}){
  const c=new Chess(s.fen),budget=nodeBudget||{easy:150,medium:500,hard:1200}[level],depthLimit={easy:1,medium:2,hard:3}[level];let nodes=0;
  const visit=()=>{if(++nodes>budget)throw ABORT};
  function quiet(alpha,beta,ply){
    visit();const moves=c._moves(),checked=c.isCheck();if(!moves.length)return checked?-MATE+ply:0;
    let best=checked?-Infinity:evaluation(c);if(!checked){if(best>=beta)return best;alpha=Math.max(alpha,best)}
    if(ply>=7)return best===-Infinity?evaluation(c):best;
    for(const m of moves.filter(m=>checked||m.captured||m.promotion).sort((a,b)=>order(b)-order(a))){c._makeMove(m);let value;try{value=-quiet(-beta,-alpha,ply+1)}finally{c._undoMove()}best=Math.max(best,value);alpha=Math.max(alpha,value);if(alpha>=beta)break}
    return best;
  }
  function search(depth,alpha,beta,ply){
    if(!depth)return quiet(alpha,beta,ply);visit();const moves=c._moves();if(!moves.length)return c.isCheck()?-MATE+ply:0;
    if(c._halfMoves>=100||c.isInsufficientMaterial())return 0;
    let best=-Infinity;for(const m of moves.sort((a,b)=>order(b)-order(a))){c._makeMove(m);let value;try{value=-search(depth-1,-beta,-alpha,ply+1)}finally{c._undoMove()}best=Math.max(best,value);alpha=Math.max(alpha,value);if(alpha>=beta)break}return best;
  }
  const legal=c._moves(),key=a=>a.from+':'+a.to+':'+(a.promotion||''),byKey=new Map(scored.map(v=>[key(v.action),v]));
  // Always complete a shallow safety pass before spending the optional search
  // budget. Exhausting a deeper iteration cannot restore an unchecked move.
  let completed=legal.map(move=>{const action=coreAction(move);c._makeMove(move);let tactic;
    try{const replies=c._moves();tactic=replies.length?-evaluation(c):c.isCheck()?MATE-1:0;
      for(const reply of replies){c._makeMove(reply);try{if(c.isCheck()&&!c._moves().length){tactic=-MATE+2;break}if(reply.captured){let after=evaluation(c);for(const r of c._moves().filter(m=>m.to===reply.to&&m.captured).slice(0,4)){c._makeMove(r);try{after=Math.max(after,-evaluation(c))}finally{c._undoMove()}}tactic=Math.min(tactic,after)}}finally{c._undoMove()}}
    }finally{c._undoMove()}const hint=byKey.get(key(action))?.score||0;return {action,tactic,rank:tactic+Math.max(-120,Math.min(120,hint))*.14}});
  const forcedLoss=new Map(completed.filter(c=>c.tactic<=-MATE+2).map(c=>[key(c.action),c.tactic]));
  for(let depth=1;depth<=depthLimit;depth++){
    const iteration=[];let aborted=false;
    for(const move of legal){const action=coreAction(move);c._makeMove(move);try{const tactic=Math.min(-search(depth-1,-Infinity,Infinity,1),forcedLoss.get(key(action))??Infinity),hint=byKey.get(key(action))?.score||0;iteration.push({action,tactic,rank:tactic+Math.max(-120,Math.min(120,hint))*.14})}catch(e){if(e!==ABORT)throw e;aborted=true;break}finally{c._undoMove()}}
    if(aborted)break;completed=iteration;
  }
  // A complete first pass is guaranteed even when a tactical extension exhausted
  // the budget: reuse legal one-step material and capture safety from the caller.
  if(!completed.length)return scored.slice().sort((a,b)=>b.score-a.score)[0]?.action||coreAction(legal[0]);
  completed.sort((a,b)=>b.rank-a.rank);const best=completed[0],margin=level==='easy'?65:level==='medium'?18:5;
  const book=bookCandidates(s,seat,completed.map(c=>c.action),level),bookSet=new Set(book.map(key));
  const bookSafe=completed.filter(v=>v.tactic>=best.tactic-35&&v.rank>=best.rank-50&&bookSet.has(key(v.action)));
  const pool=best.tactic>MATE-100?completed.filter(c=>c.tactic===best.tactic):bookSafe.length?bookSafe:completed.filter(c=>c.rank>=best.rank-margin);
  return pool[Math.min(pool.length-1,Math.floor(random()*pool.length))].action;
}
