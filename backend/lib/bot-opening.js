import {initialMulti,friendly} from '../../docs/multiplayer-rules.js';

const homes=new Map();
function multiHome(s){const key=s.mode+':'+s.multi.geometry;if(!homes.has(key))homes.set(key,initialMulti(s.mode,300,'',s.multi.geometry||'cross').multi.board);return homes.get(key)}

/** Reward completing development, rather than receiving the same pawn-progress bonus forever. */
export function openingScore(s,seat,action,board,color){
  if(s.plies>=30||!action.from)return 0;
  const p=board[action.from];if(!p)return 0;
  const dest=action.exit||action.to,target=board[action.to];if(target&&target.color!==color)return 0;
  const own=Object.entries(board).filter(([,q])=>q.color===color),home=color==='w'?'1':'8',pawnHome=color==='w'?'2':'7';
  const minorHome=own.filter(([at,q])=>['n','b'].includes(q.type)&&at[1]===home).length;
  const pawnsOut=own.filter(([at,q])=>q.type==='p'&&at[1]!==pawnHome).length;
  if(!minorHome)return p.type==='k'&&Math.abs(action.from.charCodeAt(0)-dest.charCodeAt(0))===2?65:0;
  if(['n','b'].includes(p.type)){
    if(action.from[1]===home&&dest[1]!==home)return 60+(p.type==='b'?5:0);
    if(dest[1]===home&&action.from[1]!==home)return -55;
    return -22; // Finish developing other pieces before moving the same officer again.
  }
  if(p.type==='p'){
    let score=0;
    if(action.from[1]!==pawnHome)score-=32;
    if(pawnsOut>=2)score-=40;
    if('de'.includes(dest[0])&&action.from[1]===pawnHome&&pawnsOut<2)score+=20;
    if('abgh'.includes(dest[0]))score-=18;
    if(dest[0]==='f')score-=25;
    return score;
  }
  if(p.type==='q')return -35;
  if(p.type==='r')return -18;
  if(p.type==='k')return Math.abs(action.from.charCodeAt(0)-dest.charCodeAt(0))===2?80:['hill','shrinking'].includes(s.mode)?0:-35;
  return 0;
}

export function multiOpeningScore(s,seat,from,to){
  if(s.plies>=Object.keys(s.players).length*10)return 0;
  const board=s.multi.board,p=board[from],target=board[to];if(target&&!friendly(s.mode,target.owner,seat))return 0;
  const home=multiHome(s),isHome=(at,q)=>home[at]?.owner===seat&&home[at]?.type===q.type;
  const own=Object.entries(board).filter(([,q])=>q.owner===seat),minorHome=own.filter(([at,q])=>['n','b'].includes(q.type)&&isHome(at,q)).length;
  if(!minorHome)return 0;
  if(['n','b'].includes(p.type))return isHome(from,p)&&!isHome(to,p)?65:isHome(to,p)?-45:-22;
  if(p.type==='p'){
    const pawnsOut=own.filter(([at,q])=>q.type==='p'&&!isHome(at,q)).length,pawns=Object.entries(home).filter(([,q])=>q.owner===seat&&q.type==='p').map(([at])=>at),file=pawns.indexOf(from);
    return (file===3||file===4?15:0)-(file===0||file===7?15:0)-(file===-1?30:0)-(pawnsOut>=2?40:0);
  }
  return p.type==='q'?-30:p.type==='r'?-18:p.type==='k'?-25:0;
}
