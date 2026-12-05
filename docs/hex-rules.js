// A threefold rotationally symmetric axial hex board; one identical camp per side.
export const HEX_RADIUS=7;
export const HEX_ROOK=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
export const HEX_BISHOP=[[1,1],[-1,2],[-2,1],[-1,-1],[1,-2],[2,-1]];
export const HEX_KNIGHT=[[2,1],[1,2],[-1,3],[-2,3],[-3,2],[-3,1],[-2,-1],[-1,-2],[1,-3],[2,-3],[3,-2],[3,-1]];
export const hexCell=(q,r)=>`${q},${r}`;
export function validHex(q,r){return Number.isInteger(q)&&Number.isInteger(r)&&Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r))<=HEX_RADIUS}
export function hexParse(square){if(typeof square!=='string'||! /^-?\d{1,2},-?\d{1,2}$/.test(square))return null;const p=square.split(',').map(Number);return hexCell(...p)===square&&validHex(...p)?p:null}
export function hexRotate(q,r,n=1){for(let i=0;i<((n%3)+3)%3;i++)[q,r]=[-q-r,q];return [q,r]}
export const hexLabel=square=>{const [q,r]=square.split(',').map(Number);return `${String.fromCharCode(97+q+7)}${8-r}`};
export const hexForward=seat=>hexRotate(0,-1,+seat[1]);
export const isHex=state=>state.multi?.geometry==='hex-v1';
export function hexCells(){const cells=[];for(let r=-7;r<=7;r++)for(let q=-7;q<=7;q++)if(validHex(q,r))cells.push([q,r]);return cells}
export function hexArmy(){const board={};for(let seat=0;seat<3;seat++)for(let i=0;i<8;i++){const owner=`p${seat}`,q=-7+i;board[hexCell(...hexRotate(q,7,seat))]={owner,type:['r','n','b','q','k','b','n','r'][i]};board[hexCell(...hexRotate(q,6,seat))]={owner,type:'p'}}return board}
export function hexMoves(state,from,friendly){
  const pos=hexParse(from),piece=state.multi.board[from];if(!pos||!piece||!state.multi.alive[piece.owner])return [];
  const [q,r]=pos,board=state.multi.board,result=[];
  const add=(a,b)=>{if(!validHex(a,b))return false;const target=board[hexCell(a,b)];if(!target||!friendly(state.mode,piece.owner,target.owner))result.push(hexCell(a,b));return !target};
  const rays=dirs=>{for(const [dq,dr]of dirs)for(let n=1;n<15;n++)if(!add(q+dq*n,r+dr*n))break};
  if(piece.type==='p'){
    const [dq,dr]=hexForward(piece.owner),next=hexCell(q+dq,r+dr);
    if(validHex(q+dq,r+dr)&&!board[next]){result.push(next);const [homeQ,homeR]=hexRotate(q,r,3-(+piece.owner[1]));if(homeR===6&&homeQ>=-7&&homeQ<=0&&validHex(q+2*dq,r+2*dr)&&!board[hexCell(q+2*dq,r+2*dr)])result.push(hexCell(q+2*dq,r+2*dr))}
    for(const direction of [[-1,0],[1,-1]]){const [a,b]=hexRotate(...direction,+piece.owner[1]),target=board[hexCell(q+a,r+b)];if(validHex(q+a,r+b)&&target&&!friendly(state.mode,piece.owner,target.owner))result.push(hexCell(q+a,r+b))}
  }else if(piece.type==='k'){for(const [a,b]of [...HEX_ROOK,...HEX_BISHOP])add(q+a,r+b)}
  else{if(['r','q'].includes(piece.type))rays(HEX_ROOK);if(['b','q'].includes(piece.type))rays(HEX_BISHOP);if(piece.type==='n')for(const [a,b]of HEX_KNIGHT)add(q+a,r+b)}
  return [...new Set(result)];
}
