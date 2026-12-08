import {threeBoardMarkup} from './three-view.js';
import {isThreeBoard} from './three-rules.js';
import {hexCells,hexRotate,hexLabel,isHex} from './hex-rules.js';
import {validCell,multiLabel} from './multiplayer-rules.js?v=review-1';
import {sharedMode} from './party-modes.js?v=party-2';
import {armyColor,seatName} from './multiplayer-colors.js?v=party-2';
import {partyMark} from './party-view.js?v=party-2';
import {insideRing} from './extra-rules.js';
import {PORTAL_LAYOUTS} from './game.js?v=party-2';
export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const names={p:'Bauer',r:'Turm',n:'Springer',b:'Läufer',q:'Dame',k:'König'};
const image=(p,mode)=>`<img src="pieces/${p.owner?'teams/'+armyColor(mode,p.owner):p.color}${p.type.toUpperCase()}.svg" alt="" draggable="false">`;
export function replayBoard(position,boardId,rotation=0,event=null){
 const board=position.boards[boardId]||{},s={...position,multi:position.multi?{...position.multi,board}:undefined,lastEvent:event};
 if(s.multi&&isThreeBoard(s))return {className:'three-board',html:threeBoardMarkup(s,{layout:s.multi.layout||'hexagon',rotation:rotation%3,selected:null,moves:[],queue:null}).replaceAll('data-multi-square','data-replay-square').replaceAll('role="button" tabindex="0"','role="img"')};
 const cell=(at,p,dark,extra='',symbol='',style='',label=at)=>`<div class="review-cell ${dark?'dark':''} ${event?.from===at||event?.to===at?'review-last':''}${extra}" data-replay-square="${at}" role="img" aria-label="${esc(label)}, ${p?esc((p.owner?seatName(s.mode,p.owner):p.color==='w'?'Weiß':'Schwarz')+' '+names[p.type]):'leer'}" ${style?`style="${style}"`:''}>${p?image(p,s.mode):''}<small aria-hidden="true">${esc(label)}</small>${symbol}</div>`;
 if(s.multi&&isHex(s))return {className:'review-hex',html:hexCells().map(([q,r])=>{const[a,b]=hexRotate(q,r,rotation%3),at=q+','+r;return cell(at,board[at],((q-r)%3+3)%3!==0,'', '',`left:${50+(a+b/2)*6.25}%;top:${50+b*5.4}%;`,hexLabel(at))}).join('')};
 let html='';
 if(s.multi){const lo=sharedMode(s.mode)?3:0,hi=sharedMode(s.mode)?11:14;
  for(let row=lo;row<hi;row++)for(let col=lo;col<hi;col++){let x=col,y=row;for(let i=0;i<rotation%4;i++)[x,y]=[13-y,x];if(!validCell(s.mode,x,y)){html+='<span class="review-void"></span>';continue}const at=x+','+y,mark=partyMark(s,at);html+=cell(at,board[at],(x+y)%2,mark.classes,mark.html,'',multiLabel(s,at))}
  return {className:sharedMode(s.mode)?'review-eight':'review-cross',html};
 }
 for(let row=0;row<8;row++)for(let col=0;col<8;col++){
  const flipped=rotation%4>=2,x=flipped?7-col:col,y=flipped?row:7-row,at=String.fromCharCode(97+x)+(y+1),gone=s.mode==='shrinking'&&!insideRing(at,s.extra?.ring||0),gate=s.mode==='chaos'?PORTAL_LAYOUTS[s.duel?.portalIndex||0].findIndex(pair=>pair.includes(at)):-1;
  html+=cell(at,board[at],(x+y)%2===0,gone?' review-gone':gate>=0?' review-portal portal-'+gate:'',gate>=0?'<span class="review-gate" aria-hidden="true"></span>':'');
 }
 return {className:'review-eight',html};
}
