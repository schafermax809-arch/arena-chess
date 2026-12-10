import {Chess,swapPosition,powerPosition,portalMoves,PORTAL_LAYOUTS,draftFen,scanSquares} from './rules.js';
import {POWERS,readyPower,spendPower,rechargePower,validArmy} from '../../docs/abilities.js';
import {playCore} from '../../docs/chess-core.js';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const opposite=color=>color==='w'?'b':'w';
const square=value=>typeof value==='string'&&/^[a-h][1-8]$/.test(value);
export function restoreChess(s){const c=new Chess(s.baseFen);for(const move of s.moves)c.move(move);return c}
function finish(s,c){const noMoves=s.mode==='chaos'?!portalMoves(c,PORTAL_LAYOUTS[s.portalIndex]).length:!c.moves().length;if(noMoves){if(c.isCheck()){s.winner=opposite(c.turn());s.ended=`${s.players[s.winner]} gewinnt durch Schachmatt.`}else s.ended='Remis durch Patt.'}else if(c.isInsufficientMaterial())s.ended='Remis: zu wenig Material.';else if(c.isThreefoldRepetition())s.ended='Remis durch dreifache Wiederholung.';else if(c.isDraw())s.ended='Remis.';if(s.ended)s.phase='finished'}
export function applyAction(s,color,action,id,now,search=false){
  if(action?.type==='draft'){
    if(s.mode!=='draft'||!['waiting','drafting'].includes(s.phase)||s.draft[color])fail(409,'Deine Armee kann jetzt nicht mehr geändert werden.');
    if(!validArmy(action.army))fail(400,'Wähle sieben Offiziere mit höchstens 31 Punkten.');
    s.draft[color]=[...action.army];s.lastEvent={id,type:'draft',color};
    if(s.players.b&&s.draft.w&&s.draft.b){s.fen=draftFen(s.draft.w,s.draft.b);s.baseFen=s.fen;s.moves=[];s.phase='playing';s.turnStartedAt=now;s.lastEvent={id,type:'start'}}
    return;
  }
  if(s.phase!=='playing')fail(409,s.phase==='waiting'?'Dein Gegenüber ist noch nicht beigetreten.':'Diese Partie ist beendet.');
  if(action?.type==='resign'){s.phase='finished';s.winner=opposite(color);s.ended=`${s.players[s.winner]} gewinnt durch Aufgabe.`;s.lastEvent={id,type:'resign',color};return}
  if(s.turn!==color)fail(409,'Dein Gegenüber ist am Zug.');
  const c=search?new Chess(s.fen):restoreChess(s);let event;
  if(action?.type==='scan'){
    if(s.mode!=='fog'||!s.scouts[color]||!square(action.to))fail(400,'Diese Aufklärung ist nicht verfügbar.');
    s.scouts[color]=false;s.revealed[color]=scanSquares(action.to);s.lastEvent={id,type:'scan',to:action.to,color};return;
  }
  if(action?.type==='move'){
    if(!square(action.from)||!square(action.to)||!['q','r','b','n'].includes(action.promotion||'q'))fail(400,'Dieser Zug ist ungültig.');
    let variant=null;if(s.mode==='chaos'){variant=portalMoves(c,PORTAL_LAYOUTS[s.portalIndex]).find(m=>m.from===action.from&&m.to===action.to&&(!m.promotion||m.promotion===(action.promotion||'q')));if(!variant)fail(400,'Dieser Portalzug ist nicht möglich.')}
    let move;try{move=search&&s.mode!=='chaos'?playCore(c,action):c.move({from:action.from,to:action.to,promotion:action.promotion||'q'})}catch{fail(400,'Dieser Zug ist nicht möglich.')}
    if(move.captured)s.captured[opposite(color)].push(move.captured);
    s.moves.push(move.san);if(variant?.transported){c.load(variant.fen);s.baseFen=c.fen();s.moves=[]}if(search){s.baseFen=c.fen();s.moves=[]}
    s.plies++;s.actions.push({number:s.plies,from:move.from,to:move.to,exit:variant?.exit,san:move.san+(variant?.transported?` ↝ ${variant.exit}`:''),color});
    event={id,type:'move',from:move.from,to:move.to,exit:variant?.exit,portalEntry:variant?.transported?move.to:null,capture:!!move.captured,color};
    if(s.mode==='powers')rechargePower(s.abilities[color]);
  }else if(Object.hasOwn(POWERS,action?.type||'')){
    const type=action.type,ability=s.abilities[color];
    if(s.mode!=='powers'||!readyPower(ability,type))fail(400,'Diese Fähigkeit steht dir nicht zur Verfügung.');
    if(!square(action.to)||(type!=='recall'&&!square(action.from)))fail(400,'Wähle gültige Felder.');
    if(type==='recall'&&!s.captured[color].includes(action.piece))fail(400,'Diese Figur wurde nicht geschlagen.');
    const fen=type==='swap'?swapPosition(c,action.from,action.to):powerPosition(c,type,action.from,action.to,action.piece);
    if(!fen)fail(400,'Dieser Spezialzug ist nicht möglich. Dein König muss geschützt bleiben.');
    if(type==='recall')s.captured[color].splice(s.captured[color].indexOf(action.piece),1);
    c.load(fen);s.baseFen=fen;s.moves=[];spendPower(ability,type);s.plies++;
    s.actions.push({special:`${s.players[color]}: ${POWERS[type].name} ${type==='swap'?`${action.from} ↔ ${action.to}`:type==='recall'?`auf ${action.to}`:`${action.from} → ${action.to}`}`});
    event={id,type,from:action.from,to:action.to,color};
  }else fail(400,'Diese Aktion wird nicht unterstützt.');
  s.fen=c.fen();s.turn=c.turn();s.turnStartedAt=now;
  if(s.mode==='fog')s.revealed[color]=[];
  if(s.mode==='chaos'&&s.plies%6===0){s.portalIndex=(s.portalIndex+1)%PORTAL_LAYOUTS.length;s.actions.push({special:'Die Portale sind gewandert.'});event.portalShift=true}
  s.lastEvent=event;finish(s,c);
  if(s.plies>=600&&!s.ended){s.phase='finished';s.ended='Remis nach 600 Zügen.'}
}
