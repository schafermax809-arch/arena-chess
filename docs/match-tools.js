import {Chess} from './vendor/chess.js';
import {teamMode,sharedMode,isParty,teamOf} from './party-modes.js?v=party-2';
import {canControl,partyMoves} from './party-rules.js?v=party-2';
import {multiMoves,validCell,multiLabel} from './multiplayer-rules.js?v=party-2';
import {isThreeBoard,threePlan} from './three-rules.js';
import {hexRotate,validHex,isHex,hexLabel} from './hex-rules.js';
import {extraSeats,extraSeat,extraPieces,insideRing} from './extra-rules.js';
import {extraLegal} from './extra-rules.js';
import {portalMoves,PORTAL_LAYOUTS} from './game.js?v=online-2';
export const ownTurn=s=>s?.extra?s.extra.active.includes(s.you):s?.turn===s?.you;
export function premoveIdentity(s,a){
  if(!s||!a)return null;
  if(a.type==='drop')return s.extra?.pockets[s.you]?.[a.piece]>0?`${s.you}:${a.piece}:reserve`:null;
  const p=s.multi?s.multi.board[a.from]:s.extra?extraPieces(s,a.board)[a.from]:s.fog?s.fog.pieces[a.from]:new Chess(s.fen).get(a.from);
  const owner=s.multi?isParty(s.mode)&&canControl(s,s.you,p)?s.you:p?.owner:s.extra?p?.color===extraSeat(s.mode,s.you).color?s.you:null:p?.color;
  return p&&owner===s.you&&(!s.multi||s.multi.alive[s.you])?`${owner}:${p.type}:${p.id||''}`:null;
}
export function premoveLegal(s,a,now){
  if(!ownTurn(s)||!premoveIdentity(s,a))return false;
  if(s.multi)return multiMoves(s,a.from).includes(a.to);
  const moves=s.extra?extraLegal(s,s.you,now):s.fog?s.fog.legalMoves:s.mode==='chaos'?portalMoves(new Chess(s.fen),PORTAL_LAYOUTS[s.portalIndex]):new Chess(s.fen).moves({verbose:true});
  return moves.some(m=>m.to===a.to&&(a.type==='drop'?m.type==='drop'&&m.piece===a.piece:m.from===a.from)&&(!m.promotion||m.promotion===(a.promotion||'q')));
}
export const PIECE_POINTS={p:1,n:3,b:3,r:5,q:9,k:0};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const sumMaterial=pieces=>pieces.reduce((sum,p)=>sum+(PIECE_POINTS[p?.type]||0),0);
export function materialState(s){
  const totals={},advantages={},hidden=new Set();
  if(s.mode==='draft'&&!s.fen){for(const id of ['w','b']){if(id===s.you&&s.draft?.own)totals[id]=8+sumMaterial(s.draft.own.map(type=>({type})));else hidden.add(id)}}
  else if(s.multi){for(const id of Object.keys(s.players)){totals[id]=sumMaterial(Object.values(s.multi.board).filter(p=>sharedMode(s.mode)?teamOf(p.owner)===teamOf(id):p.owner===id));if(s.multi.fog&&teamOf(id)!==teamOf(s.you))hidden.add(id)}}
  else if(s.extra){for(const id of extraSeats(s.mode)){const seat=extraSeat(s.mode,id);totals[id]=sumMaterial(Object.values(extraPieces(s,seat.board)).filter(p=>p.color===seat.color));if(s.mode==='tandem')for(const[type,count]of Object.entries(s.extra.pockets[id]))totals[id]+=PIECE_POINTS[type]*count}}
  else if(s.mode==='fog'&&s.phase!=='finished'){
    const pieces=s.fog?.pieces||Object.fromEntries(new Chess(s.fen).board().flat().filter(Boolean).map(p=>[p.square,p]));
    for(const id of ['w','b']){if(s.concealed||id!==s.you)hidden.add(id);else totals[id]=sumMaterial(Object.values(pieces).filter(p=>p.color===id))}
  }else{const pieces=new Chess(s.fen).board().flat().filter(Boolean);for(const id of ['w','b'])totals[id]=sumMaterial(pieces.filter(p=>p.color===id))}
  const ids=Object.keys(totals);
  if(!hidden.size&&ids.length===2){advantages[ids[0]]=totals[ids[0]]-totals[ids[1]];advantages[ids[1]]=-advantages[ids[0]]}
  const team=teamMode(s.mode)?id=>Number(id[1])%2:s.mode==='juggernaut'?id=>id==='p0'?0:1:s.mode==='tandem'?id=>extraSeat(s.mode,id).team:null;
  if(team&&!hidden.size){const values={};for(const id of ids)values[team(id)]=(values[team(id)]||0)+totals[id];for(const id of ids)advantages[id]=(values[team(id)]-(Object.values(values).reduce((a,b)=>a+b,0)-values[team(id)]))/(sharedMode(s.mode)?2:1)}
  return {totals,advantages,hidden,reserve:s.mode==='tandem',teams:!!team};
}
export function materialHTML(material,id){
  if(material.hidden.has(id))return '<div class="material-stat concealed-material">Material verdeckt</div>';
  const value=material.totals[id]??0,delta=material.advantages[id]||0;
  return `<div class="material-stat" title="Bauer 1, Springer 3, Läufer 3, Turm 5, Dame 9. Der König zählt nicht zum Materialwert.${material.reserve?' Reservefiguren sind eingeschlossen.':''}"><span>${value} Punkte${material.reserve?' inkl. Reserve':''}</span>${delta>0?`<b aria-label="${material.teams?'Team-':''}Materialvorteil ${delta} Punkte">+${delta}</b>`:''}</div>`;
}
export function standardPlan(from,piece){
  if(!piece||! /^[a-h][1-8]$/.test(from))return [];const x=from.charCodeAt(0)-97,y=Number(from[1])-1,out=[];
  const add=(a,b)=>{if(a>=0&&a<8&&b>=0&&b<8)out.push(String.fromCharCode(97+a)+(b+1))};
  if(piece.type==='p'){const d=piece.color==='w'?1:-1;for(const dx of [-1,0,1])add(x+dx,y+d);if(y===(piece.color==='w'?1:6))add(x,y+2*d)}
  else if(piece.type==='n')for(const[a,b]of [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]])add(x+a,y+b);
  else if(piece.type==='k'){for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)if(a||b)add(x+a,y+b);if(from===(piece.color==='w'?'e1':'e8')){add(2,y);add(6,y)}}
  else for(const[a,b]of piece.type==='r'?[[1,0],[-1,0],[0,1],[0,-1]]:piece.type==='b'?[[1,1],[1,-1],[-1,1],[-1,-1]]:[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]])for(let n=1;n<8;n++)add(x+n*a,y+n*b);
  return [...new Set(out)];
}
export function multiPlan(s,from){
  if(isParty(s.mode))return partyMoves(s,from);
  if(isThreeBoard(s))return threePlan(s,from);
  const p=s.multi.board[from];if(!p)return [];const copy={...s,multi:{...s.multi,board:{[from]:p}}},out=multiMoves(copy,from);
  if(p.type==='p'){
    const[x,y]=from.split(',').map(Number);
    if(isHex(s))for(const direction of [[-1,0],[1,-1]]){const[a,b]=hexRotate(...direction,Number(p.owner[1]));if(validHex(x+a,y+b))out.push(`${x+a},${y+b}`)}
    else{const [dx,dy]=[[0,-1],[1,0],[0,1],[-1,0]][Number(p.owner[1])];for(const side of [-1,1]){const a=x+dx+(dy?side:0),b=y+dy+(dx?side:0);if(validCell(s.mode,a,b))out.push(`${a},${b}`)}}
  }
  return [...new Set(out)];
}
export function extraPlan(s,seat,from,reserve){
  const info=extraSeat(s.mode,seat),pieces=extraPieces(s,info.board);
  if(reserve){const out=[];for(const f of 'abcdefgh')for(let rank=1;rank<=8;rank++){const to=f+rank;if(!pieces[to]&&(reserve!=='p'||rank!==1&&rank!==8))out.push(to)}return out}
  return standardPlan(from,pieces[from]).filter(at=>s.mode!=='shrinking'||insideRing(at,s.extra.ring));
}
export function renderRematch(container,state,room){
  if(!container)return;container.hidden=state?.phase!=='finished';if(container.hidden)return;
  const votes=state.rematch?.votes||[],needed=Object.values(state.players).filter(name=>name!==null).length,accepted=votes.includes(state.you),key=JSON.stringify([votes,needed,state.you,room.connected,room.busy]);
  if(container.dataset.key===key)return;container.dataset.key=key;
  container.innerHTML=`<div class="rematch-count"><strong>Rematch</strong><span>${votes.length} von ${needed} bereit</span></div><p>${accepted?'Du bist bereit. Warte auf die anderen.':votes.length?'Ein Rematch wurde angeboten.':'Spielt mit denselben Personen erneut.'}</p><button class="${accepted?'subtle-button':'primary'}" data-rematch-action="${accepted?'cancel-rematch':'rematch'}" ${!room.connected||room.busy?'disabled':''}>${accepted?'Bereitschaft zurückziehen':votes.length?'Rematch annehmen':'Rematch anbieten'}</button>`;
  container.querySelector('[data-rematch-action]').onclick=e=>room.command({type:e.currentTarget.dataset.rematchAction});
}
export function renderPremove(container,room,onCancel){
  if(!container)return;const q=room?.premove;container.hidden=!q;if(!q)return;
  const square=at=>room.state?.multi?multiLabel(room.state,at):at;
  const text=q.action.type==='drop'?`${{p:'Bauer',n:'Springer',b:'Läufer',r:'Turm',q:'Dame'}[q.action.piece]} auf ${q.action.to}`:`${square(q.action.from)} → ${square(q.action.to)}`;
  container.innerHTML=`<span>Premove <strong>${esc(text)}</strong></span><button type="button" class="text-button" aria-label="Premove abbrechen">Abbrechen</button>`;container.querySelector('button').onclick=onCancel;
}
export function markPremove(board,room,selector,readSquare){for(const cell of board.querySelectorAll(selector)){const at=readSquare(cell),action=room?.premove?.action;cell.classList.toggle('premove-from',!!action?.from&&action.from===at);cell.classList.toggle('premove-to',!!action&&action.to===at)}}
