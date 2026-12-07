import {MODE_NAMES} from './mode-names.js';
import {PARTY_MODES,isParty,teamMode,sharedMode,partyInitial,partyMoves,applyParty,settleParty,partyLabel} from './party-rules.js?v=party-2';
import {hexArmy,hexMoves,hexForward,validHex,hexLabel,isHex} from './hex-rules.js';
import {isThreeBoard,threeArmy,threeMoves,threeMovedPiece,threeLabel} from './three-rules.js';
export {isHex} from './hex-rules.js';
export const SEATS=['p0','p1','p2','p3'];
export const SEAT_NAMES={p0:'Rot',p1:'Blau',p2:'Gold',p3:'Grün'};
export const PIECE_NAMES={p:'Bauer',r:'Turm',n:'Springer',b:'Läufer',q:'Dame',k:'König'};
const COMMON=['Ein Kreuzbrett, eine eigene Armee pro Person. Rot beginnt; danach geht es im Uhrzeigersinn weiter.','Königsschlag: Es gibt kein Schach oder Schachmatt. Wer einen König schlägt, entfernt dessen gesamte Armee. Du darfst deinen König deshalb niemals ungeschützt lassen.','Figuren ziehen wie gewohnt. Bauern laufen zur gegenüberliegenden Brettkante und werden dort automatisch zur Dame. Keine Rochade und kein en passant.','Die Partie startet erst, wenn alle Plätze besetzt sind. Jede Person hat eine eigene Uhr. Aufgabe oder Zeitablauf eliminieren nur die betreffende Armee. Ohne Zugmöglichkeit wird dein Zug übersprungen.'];
export const MULTI_MODES={
  ...PARTY_MODES,
  teams:{name:'2v2',label:MODE_NAMES.teams,count:4,tag:'Zwei Teams',headline:'Zu zweit einen Zug voraus.',description:'Vier Armeen. Zwei Farbenpaare. Ein gemeinsamer Sieg.',rules:[...COMMON,'Rot 1 und Rot 2 spielen gegen Blau 1 und Blau 2. Die Partner sitzen gegenüber. Verbündete Figuren können nicht geschlagen werden; sie blockieren Wege.','Ein geschlagener König eliminiert nur diesen Spieler. Das Team gewinnt, sobald beide gegnerischen Könige gefallen sind.']},
  three:{name:'1v1v1',label:MODE_NAMES.three,count:3,tag:'Jeder gegen jeden',headline:'Ein Gegner mehr. Ein Plan weniger.',description:'Drei gleichwertige Seiten. Ein symmetrisches Sechseck.',rules:[COMMON[0].replace('Ein Kreuzbrett','Ein dreifach symmetrisches Sechseck'),COMMON[1],'Auf Hexfeldern zieht der Turm entlang der sechs geraden Feldreihen, der Läufer in sechs diagonalen Richtungen. Die Dame kombiniert beides. Der König geht einen geraden oder diagonalen Schritt. Der Springer springt zwei Felder gerade und eines seitlich: zwölf mögliche Sprünge.','Bauern ziehen zur gegenüberliegenden Seite; von ihrer Startreihe dürfen sie zwei Felder ziehen. Sie schlagen auf den beiden schrägen Feldern vor sich und werden an der gegenüberliegenden Brettkante automatisch zur Dame. Keine Rochade und kein en passant.',COMMON[3],'Die Armeen stehen im 120°-Abstand. Alle haben dieselbe Aufstellung und dieselben Wege zu beiden Gegnern. Rot, Blau und Gold spielen allein; der letzte König gewinnt.']},
  four:{name:'1v1v1v1',label:MODE_NAMES.four,count:4,tag:'Vier Seiten',headline:'Vertraue nur deinem nächsten Zug.',description:'Vier Richtungen. Keine Verbündeten. Ein letzter König.',rules:[...COMMON,'Alle vier Armeen spielen gegeneinander. Der letzte verbleibende König gewinnt.']},
  juggernaut:{name:'3v1',label:MODE_NAMES.juggernaut,count:4,tag:'Bosskampf',headline:'Drei gegen eine Übermacht.',description:'Drei Herausforderer jagen einen König mit drei Leben.',rules:[...COMMON,'Der Ersteller spielt als roter Juggernaut. Die drei blauen Herausforderer sind verbündet.','Der Boss hat drei Königstreffer und zwei verstärkte Damen: Sie ziehen zusätzlich wie Springer. Bei den ersten zwei Königstreffern bleibt der Angreifer auf seinem Feld und verbraucht seinen Zug. Der dritte Treffer besiegt den Boss.','Zugfolge: Boss, Jäger 1, Boss, Jäger 2, Boss, Jäger 3. Der Boss hat deshalb die dreifache Bedenkzeit. Eliminierte Herausforderer werden übersprungen.','Die Herausforderer gewinnen mit dem dritten Königstreffer. Der Boss gewinnt, wenn alle drei Herausforderer ausgeschieden sind.']}
};
export const isMulti=mode=>Object.hasOwn(MULTI_MODES,mode);
export const seatIds=mode=>SEATS.slice(0,MULTI_MODES[mode].count);
export const friendly=(mode,a,b)=>a===b||(teamMode(mode)&&(+a[1]%2)===(+b[1]%2))||(mode==='juggernaut'&&a!=='p0'&&b!=='p0');
export function validCell(mode,x,y){return Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&y>=0&&x<14&&y<14&&(sharedMode(mode)?x>=3&&x<=10&&y>=3&&y<=10:((x>=3&&x<=10)||(y>=3&&y<=10))&&!(mode==='three'&&x>10))}
export const cell=(x,y)=>`${x},${y}`;
export const label=square=>{const [x,y]=square.split(',').map(Number);return `${String.fromCharCode(97+x)}${14-y}`};
export const multiLabel=(state,square)=>isParty(state.mode)?partyLabel(state,square):isThreeBoard(state)?threeLabel(square):isHex(state)?hexLabel(square):label(square);
function parse(square){if(typeof square!=='string'||!/^\d{1,2},\d{1,2}$/.test(square))return null;const p=square.split(',').map(Number);return cell(...p)===square?p:null}
function position(seat,i,r){return seat===0?[3+i,13-r]:seat===1?[r,3+i]:seat===2?[10-i,r]:[13-r,10-i]}
const FORWARD=[[0,-1],[1,0],[0,1],[-1,0]];
const ORTHO=[[1,0],[-1,0],[0,1],[0,-1]],DIAG=[[1,1],[1,-1],[-1,1],[-1,-1]],KNIGHT=[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];
export function initialMulti(mode,duration,name,geometry='hex-v1'){
  const ids=seatIds(mode),board={};
  ids.forEach((owner,seat)=>{const lineup=['r','n','b','q','k','b','n','r'];if(mode==='juggernaut'&&seat===0)lineup[5]='q';lineup.forEach((type,i)=>{board[cell(...position(seat,i,0))]={owner,type};board[cell(...position(seat,i,1))]={owner,type:'p'}})});
  if(mode==='three'&&geometry==='hex-v1'){for(const key of Object.keys(board))delete board[key];Object.assign(board,hexArmy())}
  if(mode==='three'&&geometry==='three-v1'){for(const key of Object.keys(board))delete board[key];Object.assign(board,threeArmy())}
  return partyInitial({mode,duration,phase:'waiting',players:Object.fromEntries(ids.map((id,i)=>[id,i===0?name:null])),clocks:Object.fromEntries(ids.map(id=>[id,duration*(mode==='juggernaut'&&id==='p0'?3:1)])),turn:'p0',turnStartedAt:null,plies:0,actions:[],ended:null,winner:null,lastEvent:null,receipts:[],seatHashes:{},multi:{board,...(mode==='three'&&['hex-v1','three-v1'].includes(geometry)?{geometry,...(geometry==='three-v1'?{layout:'hexagon'}:{})}:{}),alive:Object.fromEntries(ids.map(id=>[id,true])),hp:mode==='juggernaut'?3:1,order:mode==='juggernaut'?['p0','p1','p0','p2','p0','p3']:ids,cursor:0}});
}
export function multiMoves(state,from){
  if(isParty(state.mode))return partyMoves(state,from);
  if(isThreeBoard(state))return threeMoves(state,from);
  if(isHex(state))return hexMoves(state,from,friendly);
  const pos=parse(from),piece=state.multi.board[from];if(!pos||!piece||!state.multi.alive[piece.owner])return [];
  const [x,y]=pos,result=[],board=state.multi.board;
  const add=(a,b)=>{if(!validCell(state.mode,a,b))return false;const target=board[cell(a,b)];if(!target||!friendly(state.mode,piece.owner,target.owner))result.push(cell(a,b));return !target};
  const rays=dirs=>{for(const [dx,dy]of dirs){for(let n=1;n<14;n++)if(!add(x+dx*n,y+dy*n))break}};
  if(piece.type==='p'){
    const [dx,dy]=FORWARD[+piece.owner[1]],next=cell(x+dx,y+dy);
    if(validCell(state.mode,x+dx,y+dy)&&!board[next]){result.push(next);const home=position(+piece.owner[1],0,1);if((dx?x===home[0]:y===home[1])&&validCell(state.mode,x+2*dx,y+2*dy)&&!board[cell(x+2*dx,y+2*dy)])result.push(cell(x+2*dx,y+2*dy))}
    for(const side of [-1,1]){const a=x+dx+(dy?side:0),b=y+dy+(dx?side:0),target=board[cell(a,b)];if(validCell(state.mode,a,b)&&target&&!friendly(state.mode,piece.owner,target.owner))result.push(cell(a,b))}
  }else if(piece.type==='k'){for(const [dx,dy]of [...ORTHO,...DIAG])add(x+dx,y+dy)}
  else{if(['r','q'].includes(piece.type))rays(ORTHO);if(['b','q'].includes(piece.type))rays(DIAG);if(piece.type==='n'||(piece.type==='q'&&state.mode==='juggernaut'&&piece.owner==='p0'))for(const [dx,dy]of KNIGHT)add(x+dx,y+dy)}
  return [...new Set(result)];
}
function eliminate(s,seat,reason){if(!s.multi.alive[seat])return;s.multi.alive[seat]=false;if(s.mode==='juggernaut'&&seat==='p0')s.multi.hp=0;for(const [square,piece]of Object.entries(s.multi.board))if(piece.owner===seat)delete s.multi.board[square];s.actions.push({special:`${s.players[seat]||SEAT_NAMES[seat]} scheidet aus: ${reason}.`})}
function winner(s){
  const alive=Object.keys(s.multi.alive).filter(id=>s.multi.alive[id]);let won=null,message=null;
  if(s.mode==='teams'){const teams=[...new Set(alive.map(id=>+id[1]%2))];if(teams.length===1){won=`team${teams[0]}`;message=teams[0]===0?'Team Rot gewinnt gemeinsam.':'Team Blau gewinnt gemeinsam.'}}
  else if(s.mode==='juggernaut'){if(!s.multi.alive.p0){won='raiders';message='Die Herausforderer besiegen den Juggernaut.'}else if(alive.length===1){won='p0';message=`${s.players.p0} gewinnt als Juggernaut.`}}
  else if(alive.length===1){won=alive[0];message=`${s.players[won]} gewinnt die Arena.`}
  if(!alive.length)message='Remis: Keine Armee ist übrig.';
  if(message){s.phase='finished';s.winner=won;s.ended=message;return true}return false;
}
function nextTurn(s){
  const m=s.multi,previous=s.turn,canMove=seat=>Object.entries(m.board).some(([square,p])=>p.owner===seat&&multiMoves(s,square).length);
  for(let n=0;n<m.order.length;n++){m.cursor=(m.cursor+1)%m.order.length;const seat=m.order[m.cursor];if(!m.alive[seat])continue;if(s.mode==='juggernaut'&&seat==='p0'){const next=m.order[(m.cursor+1)%m.order.length];if(!m.alive[next]||previous==='p0')continue}if(canMove(seat)){s.turn=seat;return}}
  if(m.alive[previous]&&canMove(previous)){s.turn=previous;return}
  s.phase='finished';s.ended='Remis: Keine Armee kann mehr ziehen.';s.winner=null;
}
export function settleMulti(s,now){
  if(isParty(s.mode))return settleParty(s,now);
  if(s.phase!=='playing'||s.turnStartedAt===null)return false;
  let elapsed=Math.max(0,now-s.turnStartedAt)/1000,changed=false;
  while(s.phase==='playing'&&elapsed>=s.clocks[s.turn]){elapsed-=s.clocks[s.turn];s.clocks[s.turn]=0;eliminate(s,s.turn,'Zeit abgelaufen');changed=true;if(winner(s))break;nextTurn(s)}
  if(s.phase==='playing')s.clocks[s.turn]=Math.max(0,s.clocks[s.turn]-elapsed);
  s.turnStartedAt=now;if(changed)s.lastEvent={type:'timeout',id:crypto.randomUUID()};return changed;
}
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
export function applyMulti(s,seat,action,id,now){
  if(isParty(s.mode))return applyParty(s,seat,action,id,now);
  if(s.phase!=='playing')fail(409,s.phase==='waiting'?'Es fehlen noch Mitspieler.':'Diese Partie ist beendet.');
  if(!s.multi.alive[seat])fail(403,'Deine Armee ist ausgeschieden. Du kannst weiter zuschauen.');
  if(action?.type==='resign'){eliminate(s,seat,'Aufgabe');if(!winner(s)&&s.turn===seat){nextTurn(s);s.turnStartedAt=now}s.lastEvent={id,type:'resign',color:seat};return}
  if(s.turn!==seat)fail(409,'Eine andere Armee ist am Zug.');
  if(action?.type!=='move')fail(400,'Diese Aktion gibt es in diesem Modus nicht.');
  const piece=s.multi.board[action.from];if(!piece||piece.owner!==seat||!multiMoves(s,action.from).includes(action.to))fail(400,'Dieser Zug ist nicht möglich.');
  const target=s.multi.board[action.to],shield=s.mode==='juggernaut'&&target?.owner==='p0'&&target.type==='k'&&s.multi.hp>1;
  if(shield){s.multi.hp--;s.actions.push({special:`${s.players[seat]} trifft den Boss. Noch ${s.multi.hp} Königstreffer.`})}
  else{
    const moved=isThreeBoard(s)?threeMovedPiece(s,action.from,action.to):{...piece};delete s.multi.board[action.from];s.multi.board[action.to]=moved;
    if(target?.type==='k')eliminate(s,target.owner,'König geschlagen');
    if(piece.type==='p'&&!isThreeBoard(s)){const [x,y]=action.to.split(',').map(Number),[dx,dy]=isHex(s)?hexForward(seat):FORWARD[+seat[1]],valid=isHex(s)?validHex(x+dx,y+dy):validCell(s.mode,x+dx,y+dy);if(!valid)s.multi.board[action.to].type='q'}
    s.actions.push({number:s.plies+1,color:seat,san:`${multiLabel(s,action.from)} ${target?'×':'–'} ${multiLabel(s,action.to)}`});
  }
  s.plies++;s.lastEvent={id,type:shield?'shield':'move',from:action.from,to:action.to,color:seat,capture:!!target};
  if(!winner(s))nextTurn(s);s.turnStartedAt=now;
  if(s.plies>=1200&&s.phase==='playing'){s.phase='finished';s.ended='Remis nach 1200 Zügen.';s.winner=null}
}
