/** Six 4×4 patches form three identical half-boards. Display geometry never changes adjacency. */
export const THREE_LAYOUTS={hexagon:'Hexagon',compact:'Compact'};
export const THREE_RULES=['Beide Brettformen haben dieselben 96 viereckigen Felder und dieselben Regeln. Alle drei Armeen beginnen mit 16 Figuren. Deine Armee steht anfangs unten.','Königsschlag statt Schachmatt: Wer einen König schlägt, entfernt dessen gesamte Armee. Der letzte verbleibende König gewinnt. Es gibt keine Rochade und kein en passant.','Türme folgen den geraden Feldreihen, Läufer den Diagonalen gleicher Feldfarbe. Damen kombinieren beides. Könige gehen einen Schritt und Springer springen zwei Felder entlang einer Reihe und eines seitlich.','An einer Bereichsgrenze setzt sich eine Zuglinie im nächsten Bereich fort. Eine Läuferdiagonale direkt durch die Brettmitte hat zwei mögliche Fortsetzungen. Die markierten Zielfelder zeigen alle zulässigen Wege.','Bauern ziehen in ihrer bisherigen Richtung weiter und schlagen schräg. Von der Startreihe dürfen sie zwei freie Felder ziehen. Beim Übergang in einen anderen Bereich bleibt ihre Vorwärtsrichtung erhalten; an einer äußeren Endreihe werden sie zur Dame.','Rot beginnt, danach folgen Blau und Gold. Aufgabe oder Zeitablauf eliminieren eine Armee; die übrigen spielen weiter. Die Form kann während der Partie als persönliche Ansicht gewechselt werden.'];
export const isThreeBoard=s=>s?.multi?.geometry==='three-v1';
export const threeCell=(p,u,v)=>`${p},${u},${v}`;
export function threeParse(at){if(typeof at!=='string'||! /^[0-5],[0-3],[0-3]$/.test(at))return null;return at.split(',').map(Number)}
export const threeCells=()=>Array.from({length:96},(_,i)=>[Math.floor(i/16),Math.floor(i/4)%4,i%4]);
export const threeRegion=p=>p%2===0?p/2:(p+1)/2%3;
export function threeLabel(at){const pos=threeParse(at);if(!pos)return '';const[p,u,v]=pos,col=p%2===0?3-v:4+u,rank=4-(p%2===0?u:v);return ['R','B','G'][threeRegion(p)]+'abcdefgh'[col]+rank}
export function threeHome(seat,column,rank=1){const n=Number(seat[1]);return column<4?threeCell(2*n,4-rank,3-column):threeCell((2*n+5)%6,column-4,4-rank)}
export function threeArmy(){const board={};for(let n=0;n<3;n++)for(let col=0;col<8;col++){const owner='p'+n;board[threeHome(owner,col)]={owner,type:['r','n','b','q','k','b','n','r'][col]};const at=threeHome(owner,col,2);board[at]={owner,type:'p',heading:threeParse(at)[0]%2===0?[-1,0]:[0,-1],moved:false}}return board}
const rotate=(d,turns)=>{let[a,b]=d;for(let i=0;i<((turns%4)+4)%4;i++)[a,b]=[b,-a];return [a||0,b||0]};
/** Crossing a patch seam rotates the local coordinate frame. A diagonal through the center has two continuations. */
export function threeStep(at,du,dv){
  const pos=threeParse(at);if(!pos||Math.abs(du)>1||Math.abs(dv)>1||!du&&!dv)return [];
  const resolve=(p,u,v,a,b,turns=0,depth=0)=>{
    if(depth>3||u>=4||v>=4)return [];
    if(u>=0&&v>=0)return [{to:threeCell(p,u,v),direction:[a,b],turns}];
    let out=[];
    if(u<0)out.push(...resolve((p+1)%6,v,-u-1,b,-a,turns+1,depth+1));
    if(v<0)out.push(...resolve((p+5)%6,-v-1,u,-b,a,turns-1,depth+1));
    return out;
  };
  const[p,u,v]=pos;return [...new Map(resolve(p,u+du,v+dv,du,dv).map(x=>[x.to+':'+x.direction,x])).values()];
}
const ORTHO=[[1,0],[-1,0],[0,1],[0,-1]],DIAG=[[1,1],[1,-1],[-1,1],[-1,-1]];
const friendly=(a,b)=>a===b;
export function threePawnActions(s,from,{planning=false}={}){
  const piece=s.multi.board[from],pos=threeParse(from);if(!piece||piece.type!=='p'||!pos)return [];
  const[p,u,v]=pos,heading=piece.heading||(p%2===0?[-1,0]:[0,-1]),out=[];
  const add=(step,capture)=>{const target=s.multi.board[step.to],allowed=planning||(capture?target&&!friendly(piece.owner,target.owner):!target);if(allowed)out.push({to:step.to,heading:rotate(heading,step.turns)})};
  for(const first of threeStep(from,...heading))if(!s.multi.board[first.to]){
    add(first,false);
    const home=threeRegion(p)===Number(piece.owner[1])&&(p%2===0?u:v)===2;
    if(!piece.moved&&home)for(const second of threeStep(first.to,...first.direction))if(!s.multi.board[second.to])out.push({to:second.to,heading:rotate(heading,first.turns+second.turns)});
  }
  const side=[-heading[1],heading[0]];
  for(const sign of [-1,1])for(const step of threeStep(from,heading[0]+side[0]*sign,heading[1]+side[1]*sign))add(step,true);
  return [...new Map(out.map(a=>[a.to,a])).values()];
}
export function threeMoves(s,from){
  const piece=s.multi.board[from];if(!piece||!threeParse(from)||!s.multi.alive[piece.owner])return [];
  if(piece.type==='p')return threePawnActions(s,from).map(a=>a.to);
  const result=new Set(),usable=to=>{const target=s.multi.board[to];if(to!==from&&(!target||!friendly(piece.owner,target.owner)))result.add(to);return !target&&to!==from};
  if(piece.type==='k'){for(const dir of [...ORTHO,...DIAG])for(const step of threeStep(from,...dir))usable(step.to)}
  else if(piece.type==='n'){
    for(const dir of ORTHO)for(const a of threeStep(from,...dir))for(const b of threeStep(a.to,...a.direction))for(const sign of [-1,1])for(const c of threeStep(b.to,-b.direction[1]*sign,b.direction[0]*sign))usable(c.to);
    for(const dir of ORTHO)for(const sign of [-1,1])for(const a of threeStep(from,-dir[1]*sign,dir[0]*sign))for(const b of threeStep(a.to,...rotate(dir,a.turns)))for(const c of threeStep(b.to,...b.direction))usable(c.to);
  }else{
    const dirs=piece.type==='r'?ORTHO:piece.type==='b'?DIAG:[...ORTHO,...DIAG],queue=dirs.map(direction=>({to:from,direction})),visited=new Set();
    while(queue.length){const current=queue.pop(),key=current.to+':'+current.direction;if(visited.has(key))continue;visited.add(key);for(const step of threeStep(current.to,...current.direction))if(usable(step.to))queue.push(step)}
  }
  return [...result];
}
export function threeMovedPiece(s,from,to){const piece=s.multi.board[from];if(piece.type!=='p')return {...piece};const action=threePawnActions(s,from).find(a=>a.to===to);if(!action)throw new Error('Invalid pawn move');const promoted=!threeStep(to,...action.heading).length;return promoted?{owner:piece.owner,type:'q'}:{...piece,heading:action.heading,moved:true}}
export function threePlan(s,from){const piece=s.multi.board[from];if(!piece)return [];const copy={...s,multi:{...s.multi,board:{[from]:piece}}};return piece.type==='p'?threePawnActions(copy,from,{planning:true}).map(a=>a.to):threeMoves(copy,from)}

/** Board shapes share all 96 logical cells; only their projected vertices differ. */
export function threeGeometry(layout='hexagon',rotation=0){
  const R=410,a=R/7.466,h=4*a/Math.sqrt(3),rotatePoint=([x,y],angle)=>{const r=angle*Math.PI/180;return [x*Math.cos(r)-y*Math.sin(r),x*Math.sin(r)+y*Math.cos(r)]};
  const polar=(radius,angle)=>rotatePoint([radius,0],angle);
  const localMid=i=>layout==='compact'?polar(i%2===0?h+4*a:8*a/Math.sqrt(3),90+i*60):polar(R*Math.sqrt(3)/2,90+i*60);
  const localVertex=i=>{const j=((i%6)+6)%6;if(layout!=='compact')return polar(R,120+j*60);return j%2===0?rotatePoint([-4*a,h+4*a],j/2*120):rotatePoint([4*a,h+4*a],((j+1)/2%3)*120)};
  const project=point=>{const[x,y]=rotatePoint(point,rotation*120);return [500+x,485+y]};
  const mid=i=>project(localMid(((i%6)+6)%6)),vertex=i=>project(localVertex(i));
  const point=(p,u,v)=>{const m=mid(p),n=mid(p+1),c=vertex(p);return [0,1].map(i=>(1-u)*(1-v)*[500,485][i]+u*(1-v)*m[i]+u*v*c[i]+(1-u)*v*n[i])};
  const cells=threeCells().map(([p,u,v])=>({at:threeCell(p,u,v),region:threeRegion(p),dark:(p+u+v)%2===1,points:[point(p,u/4,v/4),point(p,(u+1)/4,v/4),point(p,(u+1)/4,(v+1)/4),point(p,u/4,(v+1)/4)],center:point(p,(u+.5)/4,(v+.5)/4)}));
  return {cells,edges:[0,2,4].map(p=>({owner:'p'+p/2,points:[vertex(p-1),mid(p),vertex(p)]})),seams:[1,3,5].map(p=>[[500,485],mid(p)]),camps:[0,2,4].map(p=>{const[x,y]=localMid(p),n=Math.hypot(x,y);return {owner:'p'+p/2,point:project([x+x/n*49,y+y/n*49])}})};
}
