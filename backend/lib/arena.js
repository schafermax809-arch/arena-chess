import {Chess,swapPosition,powerPosition,portalMoves,PORTAL_LAYOUTS,draftFen,visibleSquares,scanSquares} from './rules.js';
import {POWERS,freshPowers,readyPower,spendPower,rechargePower,validArmy} from '../../docs/abilities.js';
import {MULTI_MODES,isMulti,seatIds,initialMulti,settleMulti,applyMulti} from '../../docs/multiplayer-rules.js';
import {EXTRA_MODES,isExtra,extraSeats,initialExtra,settleExtra,applyExtra,publicExtra} from '../../docs/extra-rules.js';
import {applySeatAction} from './lobby-seats.js';
import {listPings,sendPing} from './pings.js';
import {startRecording,appendRecording,publicRecording} from '../../docs/recording.js';
import {modeSize} from '../../docs/mode-names.js';
import {isParty,publicParty,configureArmy} from '../../docs/party-rules.js';
import {THREE_LAYOUTS} from '../../docs/three-rules.js';
import {BOT_LEVELS,botName} from '../../docs/bot-config.js';
import {chooseBotAction,activeBotSeats,syncBotTimers} from './bots.js';
const MODES=new Set(['classic','powers','chaos','draft','fog',...Object.keys(MULTI_MODES),...Object.keys(EXTRA_MODES)]);
const ORIGINS=new Set(['https://schafermax809-arch.github.io','http://127.0.0.1:4175','http://localhost:4175']);
const TTL=86400000;
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const opposite=color=>color==='w'?'b':'w';
const square=value=>typeof value==='string'&&/^[a-h][1-8]$/.test(value);
const cleanName=value=>String(value||'').trim().replace(/[\p{Cc}\p{Cf}]/gu,'').slice(0,20)||'Spieler';
const hash=async token=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),n=>n.toString(16).padStart(2,'0')).join('');
function validToken(token){if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))fail(401,'Dein Spielerschlüssel fehlt. Öffne den Raum auf deinem bisherigen Gerät.');return token}
function roomCode(){const bytes=crypto.getRandomValues(new Uint8Array(10)),alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';return Array.from(bytes,b=>alphabet[b%32]).join('')}
function seatFor(row,s,actor){const hashes=s.extra?.seatHashes||s.seatHashes;if(hashes)return Object.keys(s.players).find(id=>hashes[id]===actor)||null;return actor===row.host_hash?'w':actor===row.guest_hash?'b':null}
const received=(s,body,actor,seat)=>s.receipts.some(r=>r.id===body.id&&(r.actor?r.actor===actor:r.color===seat));
function checkRound(s,body){if(body.round===undefined?(s.round||1)>1:body.round!==(s.round||1))fail(409,'Diese Aktion gehört zu einer früheren Partie. Das Brett wird aktualisiert.')}
const hostName=(row,s)=>s.players[seatFor(row,s,row.host_hash)]||Object.values(s.players).find(Boolean)||'Ein Freund';
const lobbyFields=s=>({seatRequest:s.seatRequest||null,...(publicRecording(s)?{replay:publicRecording(s)}:{}),lobby:!!s.lobby,roomVote:s.roomVote||null,roomReady:s.roomReady||[],bots:s.bots||{}});
function changeRoomMode(s,row,mode,duration,id,boardLayout){
  if(!MODES.has(mode)||![180,300,600,900].includes(duration))fail(400,'Wähle einen verfügbaren Modus und eine gültige Bedenkzeit.');
  const hashes=s.extra?.seatHashes||s.seatHashes||{w:row.host_hash,b:row.guest_hash},members=Object.keys(s.players).filter(id=>s.players[id]!==null);
  if(members.filter(id=>!s.bots?.[id]).length>modeSize(mode))fail(409,`Dieser Modus hat ${modeSize(mode)} Plätze. Verlasst zuerst die überzähligen Plätze.`);
  members.sort((a,b)=>Number(!!s.bots?.[a])-Number(!!s.bots?.[b])||Number(hashes[b]===row.host_hash)-Number(hashes[a]===row.host_hash));
  const fresh=initialState('',mode,duration,boardLayout?'three-v1':'hex-v1',2),ids=Object.keys(fresh.players),keys={};if(mode==='three'&&boardLayout)fresh.multi.layout=boardLayout;for(const seat of ids)fresh.players[seat]=null;
  members.slice(0,ids.length).forEach((old,i)=>{fresh.players[ids[i]]=s.players[old];keys[ids[i]]=hashes[old];if(s.bots?.[old]){fresh.bots||={};fresh.bots[ids[i]]={...s.bots[old]}}});if(fresh.extra)fresh.extra.seatHashes=keys;else fresh.seatHashes=keys;
  Object.assign(fresh,{lobby:true,roomVote:null,roomReady:Object.keys(fresh.bots||{}),round:(s.round||1)+1,receipts:s.receipts,lastEvent:{id,type:'mode-change',mode}});for(const key of Object.keys(s))delete s[key];Object.assign(s,fresh);
}
async function handleLobby(request,row,operation,db,now,respond){
  const initial=JSON.parse(row.state),types=['propose-mode','vote-mode','ready','leave-room','add-bot','set-bot','remove-bot','team-army','choose-seat','reply-seat'];
  if(!operation&&request.method==='GET'&&!request.headers.get('X-Arena-Token')&&(initial.lobby||initial.roomVote))return respond({room:row.id,mode:initial.mode,duration:initial.duration,host:hostName(row,initial),phase:initial.phase,lobby:!!initial.lobby,full:Object.values(initial.players).every(Boolean),players:initial.players,availableSeats:Object.keys(initial.players).filter(id=>initial.players[id]===null),extra:!!initial.extra,multi:!!initial.multi,expiresAt:row.expires_at});
  const joining=operation==='join'&&request.method==='POST'&&initial.lobby;
  if(!joining&&!(operation==='actions'&&request.method==='POST'))return null;
  const body=await readBody(request.clone());if(!joining&&!types.includes(body.action?.type))return null;
  const actor=await hash(validToken(joining?body.token:request.headers.get('X-Arena-Token')));
  if(!joining&&(typeof body.id!=='string'||!/^[a-f0-9-]{36}$/.test(body.id)))fail(400,'Die Zugkennung ist ungültig.');
  for(let attempt=0;attempt<5;attempt++){
    const s=JSON.parse(row.state);let seat=seatFor(row,s,actor);
    if(joining){
      if(seat)return respond(publicState(row,seat,now));if(!s.lobby||s.phase!=='waiting')fail(409,'Der Raum hat die Partie bereits gestartet.');
      const available=Object.keys(s.players).filter(id=>s.players[id]===null);seat=body.seat||available[0];if(!available.includes(seat))fail(409,'Dieser Platz ist inzwischen vergeben.');
      s.seatRequest=null;s.players[seat]=cleanName(body.name);const hashes=s.extra?.seatHashes||s.seatHashes;if(!hashes)fail(409,'Dieser Raum muss zuerst in die Lobby wechseln.');hashes[seat]=actor;s.roomReady=[];s.roomVote=null;
    }else{
      if(received(s,body,actor,seat))return body.action.type==='leave-room'?respond({left:true,room:row.id}):respond(publicState(row,seat,now));
      if(!seat)fail(403,'Du hast keinen Spielplatz in diesem Raum.');checkRound(s,body);if(!['waiting','finished'].includes(s.phase))fail(409,'Die laufende Partie muss zuerst beendet werden.');
      const ids=Object.keys(s.players).filter(id=>s.players[id]!==null),a=body.action;
      if(['choose-seat','reply-seat'].includes(a.type)){applySeatAction(s,seat,a,body.id);
      }else if(a.type==='team-army'){if(s.seatRequest)fail(409,'Entscheidet zuerst die Tauschanfrage.');
        configureArmy(s,seat,a.army);s.lastEvent={id:body.id,type:a.type};
      }else if(['add-bot','set-bot','remove-bot'].includes(a.type)){
        if(!s.lobby||s.phase!=='waiting'||s.roomVote)fail(409,'Ändere Bots in der Lobby, nachdem offene Vorschläge abgestimmt wurden.');
        if(!Object.hasOwn(s.players,a.seat))fail(400,'Dieser Spielplatz gibt es nicht.');
        if(a.type!=='remove-bot'&&!Object.hasOwn(BOT_LEVELS,a.level))fail(400,'Wähle Einfach, Mittel oder Schwer.');
        s.seatRequest=null;s.bots||={};const hashes=s.extra?.seatHashes||s.seatHashes;
        if(a.type==='add-bot'){if(s.players[a.seat]!==null)fail(409,'Dieser Platz ist bereits belegt.');s.bots[a.seat]={level:a.level};s.players[a.seat]=botName(a.level);hashes[a.seat]='bot:'+crypto.randomUUID()}
        else {if(!s.bots[a.seat])fail(409,'Auf diesem Platz sitzt kein Bot.');if(a.type==='set-bot'){s.bots[a.seat].level=a.level;s.players[a.seat]=botName(a.level)}else{delete s.bots[a.seat];s.players[a.seat]=null;delete hashes[a.seat]}}
        s.roomReady=Object.keys(s.bots);s.rematch=null;s.lastEvent={id:body.id,type:a.type};
      }else if(a.type==='propose-mode'){
        s.seatRequest=null;const duration=a.duration??s.duration;if(!MODES.has(a.mode)||![180,300,600,900].includes(duration))fail(400,'Wähle einen verfügbaren Modus und eine gültige Bedenkzeit.');if(ids.filter(id=>!s.bots?.[id]).length>modeSize(a.mode))fail(409,`Für ${modeSize(a.mode)} Plätze müssen zuerst Personen den Raum verlassen.`);
        const boardLayout=a.boardLayout;if(a.mode==='three'&&boardLayout!==undefined&&!Object.hasOwn(THREE_LAYOUTS,boardLayout))fail(400,'Diese Brettform gibt es nicht.');
        s.roomReady=Object.keys(s.bots||{});s.rematch=null;s.roomVote={id:body.id,mode:a.mode,duration,...(a.mode==='three'&&boardLayout?{boardLayout}:{}),votes:[seat,...Object.keys(s.bots||{})]};if(ids.every(id=>s.roomVote.votes.includes(id)))changeRoomMode(s,row,a.mode,duration,body.id,a.mode==='three'?boardLayout:undefined);
      }else if(a.type==='vote-mode'){
        const vote=s.roomVote;if(!vote||vote.id!==a.proposalId)fail(409,'Dieser Vorschlag ist nicht mehr aktuell.');
        if(a.approve===false){s.roomVote=null;s.lastEvent={id:body.id,type:'mode-rejected'}}else{vote.votes=[...new Set([...vote.votes,seat])];if(ids.every(id=>vote.votes.includes(id)))changeRoomMode(s,row,vote.mode,vote.duration,body.id,vote.boardLayout)}
      }else if(a.type==='ready'){
        if(!s.lobby||s.phase!=='waiting')fail(409,'Öffnet zuerst die Raum-Lobby.');if(s.roomVote)fail(409,'Stimmt zuerst über den Modusvorschlag ab.');if(s.seatRequest)fail(409,'Entscheidet zuerst die offene Tauschanfrage.');
        s.roomReady=[...new Set([...(s.roomReady||[]).filter(id=>id!==seat),...Object.keys(s.bots||{})])];if(a.ready!==false)s.roomReady.push(seat);
        if(ids.length===modeSize(s.mode)&&ids.every(id=>s.roomReady.includes(id))){s.lobby=false;s.roomReady=[];s.phase=s.mode==='draft'?'drafting':'playing';s.turnStartedAt=s.phase==='playing'?now:null;s.lastEvent={id:body.id,type:'start'}}
      }else if(a.type==='leave-room'){
        if(!s.lobby&&s.phase!=='finished')fail(409,'Du kannst den Raum erst in der Lobby verlassen.');if(!s.extra&&!s.seatHashes)s.seatHashes={w:row.host_hash,b:row.guest_hash};s.seatRequest=null;s.players[seat]=null;delete(s.extra?.seatHashes||s.seatHashes)[seat];s.roomReady=[];s.roomVote=null;
      }
      s.receipts.push({id:body.id,color:seat,actor});s.receipts=s.receipts.slice(-64);
    }
    try{row=await update(db,row,s,row.guest_hash,now);return !joining&&body.action.type==='leave-room'?respond({left:true,room:row.id}):respond(publicState(row,seatFor(row,s,actor),now))}catch(error){if(error.status!==409||attempt===4)throw error;row=await load(db,row.id,now)}
  }
}
function applyRematch(s,seat,type,id,now,row){
  if(s.phase!=='finished')fail(409,'Ein Rematch ist erst nach Partieende möglich.');
  if(s.roomVote)fail(409,'Stimmt zuerst über den Modusvorschlag ab.');
  const ids=Object.keys(s.players).filter(id=>s.players[id]!==null),votes=new Set([...(s.rematch?.votes||[]),...Object.keys(s.bots||{})]);
  if(!ids.includes(seat))fail(403,'Du hast keinen Spielplatz in dieser Partie.');
  if(type==='cancel-rematch')votes.delete(seat);else votes.add(seat);
  s.rematch={votes:[...votes],needed:ids.length};if(votes.size<ids.length)return;
  const oldPlayers={...s.players},hashes={...(s.extra?.seatHashes||s.seatHashes||{w:row.host_hash,b:row.guest_hash})},oldReceipts=s.receipts,round=(s.round||1)+1;
  const fresh=initialState('',s.mode,s.duration,s.multi?.geometry||'cross',s.abilities?.w?.cooldowns?2:undefined);
  if(s.multi?.layout)fresh.multi.layout=s.multi.layout;
  const map=id=>s.mode==='tandem'?'p'+(3-Number(id[1])):ids.length===2?(id==='w'?'b':id==='b'?'w':id==='p0'?'p1':'p0'):'p'+((Number(id[1])+1)%ids.length);
  const rotated=Object.fromEntries(ids.map(id=>[map(id),oldPlayers[id]])),seatHashes=Object.fromEntries(ids.map(id=>[map(id),hashes[id]]));
  fresh.players=rotated;if(fresh.extra)fresh.extra.seatHashes=seatHashes;else fresh.seatHashes=seatHashes;
  if(s.bots)fresh.bots=Object.fromEntries(Object.entries(s.bots).map(([id,bot])=>[map(id),{...bot}]));
  fresh.phase=s.mode==='draft'?'drafting':'playing';fresh.turnStartedAt=s.mode==='draft'?null:now;fresh.round=round;fresh.receipts=oldReceipts;fresh.rematch=null;fresh.lastEvent={id,type:'rematch-start',round};
  for(const key of Object.keys(s))delete s[key];Object.assign(s,fresh);
}
async function commitRematch(db,row,body,actor,now){
  for(let attempt=0;attempt<4;attempt++){
    const s=JSON.parse(row.state),seat=seatFor(row,s,actor);if(!seat)fail(403,'Du hast keinen Spielplatz in diesem Raum.');
    if(received(s,body,actor,seat))return {row,seat};checkRound(s,body);applyRematch(s,seat,body.action.type,body.id,now,row);
    s.receipts.push({id:body.id,color:seat,actor});s.receipts=s.receipts.slice(-64);
    try{row=await update(db,row,s,row.guest_hash,now);return {row,seat:seatFor(row,s,actor)}}catch(error){if(error.status!==409||attempt===3)throw error;row=await load(db,row.id,now)}
  }
}
function initialState(name,mode,duration,geometry,powersVersion){if(isExtra(mode))return initialExtra(mode,duration,name);if(isMulti(mode))return initialMulti(mode,duration,name,geometry);return {mode,duration,phase:'waiting',players:{w:name,b:null},baseFen:new Chess().fen(),moves:[],fen:new Chess().fen(),clocks:{w:duration,b:duration},turnStartedAt:null,turn:'w',plies:0,abilities:powersVersion===2?freshPowers():{w:{swap:true,teleport:true,recall:true,energy:3},b:{swap:true,teleport:true,recall:true,energy:3}},captured:{w:[],b:[]},portalIndex:0,actions:[],draft:mode==='draft'?{w:null,b:null}:null,scouts:{w:true,b:true},revealed:{w:[],b:[]},ended:null,winner:null,lastEvent:null,receipts:[]}}
export function settleClock(state,now){startRecording(state);const changed=settleGameClock(state,now);if(changed)appendRecording(state);return changed}
function applyRecorded(s,seat,action,id,now){startRecording(s);if(s.extra)applyExtra(s,seat,action,id,now);else if(s.multi)applyMulti(s,seat,action,id,now);else applyAction(s,seat,action,id,now);if(s.recording)appendRecording(s);else startRecording(s)}
function settleGameClock(state,now){if(state.extra)return settleExtra(state,now);if(state.multi)return settleMulti(state,now);if(state.phase!=='playing'||!state.turnStartedAt)return false;const elapsed=Math.max(0,now-state.turnStartedAt)/1000;state.clocks[state.turn]=Math.max(0,state.clocks[state.turn]-elapsed);state.turnStartedAt=now;if(state.clocks[state.turn]===0){const chess=restoreChess(state);state.phase='finished';state.winner=chess.isInsufficientMaterial()?null:opposite(state.turn);state.ended=state.winner?`${state.players[state.winner]} gewinnt auf Zeit.`:'Remis nach Zeitablauf.';state.lastEvent={type:'timeout',id:crypto.randomUUID()};return true}return false}
function restoreChess(s){const c=new Chess(s.baseFen);for(const move of s.moves)c.move(move);return c}
function finish(s,c){const noMoves=s.mode==='chaos'?!portalMoves(c,PORTAL_LAYOUTS[s.portalIndex]).length:!c.moves().length;if(noMoves){if(c.isCheck()){s.winner=opposite(c.turn());s.ended=`${s.players[s.winner]} gewinnt durch Schachmatt.`}else s.ended='Remis durch Patt.'}else if(c.isInsufficientMaterial())s.ended='Remis: zu wenig Material.';else if(c.isThreefoldRepetition())s.ended='Remis durch dreifache Wiederholung.';else if(c.isDraw())s.ended='Remis.';if(s.ended)s.phase='finished'}
export function applyAction(s,color,action,id,now){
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
  const c=restoreChess(s);let event;
  if(action?.type==='scan'){
    if(s.mode!=='fog'||!s.scouts[color]||!square(action.to))fail(400,'Diese Aufklärung ist nicht verfügbar.');
    s.scouts[color]=false;s.revealed[color]=scanSquares(action.to);s.lastEvent={id,type:'scan',to:action.to,color};return;
  }
  if(action?.type==='move'){
    if(!square(action.from)||!square(action.to)||!['q','r','b','n'].includes(action.promotion||'q'))fail(400,'Dieser Zug ist ungültig.');
    let variant=null;if(s.mode==='chaos'){variant=portalMoves(c,PORTAL_LAYOUTS[s.portalIndex]).find(m=>m.from===action.from&&m.to===action.to&&(!m.promotion||m.promotion===(action.promotion||'q')));if(!variant)fail(400,'Dieser Portalzug ist nicht möglich.')}
    let move;try{move=c.move({from:action.from,to:action.to,promotion:action.promotion||'q'})}catch{fail(400,'Dieser Zug ist nicht möglich.')}
    if(move.captured)s.captured[opposite(color)].push(move.captured);
    s.moves.push(move.san);if(variant?.transported){c.load(variant.fen);s.baseFen=c.fen();s.moves=[]}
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
function publicState(row,color,now){
  const s=JSON.parse(row.state);settleClock(s,now);
  if(s.extra)return {room:row.id,you:color,revision:row.revision,expiresAt:row.expires_at,serverNow:now,round:s.round||1,rematch:s.rematch||null,...lobbyFields(s),...publicExtra(s,color)};
  const result={room:row.id,you:color,revision:row.revision,expiresAt:row.expires_at,serverNow:now,round:s.round||1,rematch:s.rematch||null,...lobbyFields(s),...Object.fromEntries(['mode','duration','phase','players','fen','clocks','turn','plies','abilities','captured','portalIndex','actions','ended','winner','lastEvent','multi'].map(k=>[k,s[k]])),presence:{w:!!s.bots?.w||now-row.seen_w<20000,b:!!s.bots?.b||!!s.players.b&&now-row.seen_b<20000}};
  if(isParty(s.mode))Object.assign(result,publicParty(s,color));
  if(s.mode==='draft'){
    result.draft={own:s.draft[color],ready:{w:!!s.draft.w,b:!!s.draft.b}};
    if(['waiting','drafting'].includes(s.phase)){delete result.fen;result.lastEvent=null}
  }
  if(s.mode==='fog'&&s.phase!=='finished'){
    const chess=restoreChess(s),visible=new Set([...visibleSquares(chess,color),...(s.revealed[color]||[])]),pieces={};
    for(const piece of chess.board().flat())if(piece&&visible.has(piece.square))pieces[piece.square]={type:piece.type,color:piece.color};
    result.fog={pieces,visible:[...visible],revealed:s.revealed[color]||[],scoutAvailable:s.scouts[color],check:s.turn===color&&chess.isCheck(),legalMoves:s.phase==='playing'&&s.turn===color?chess.moves({verbose:true}).map(m=>({from:m.from,to:m.to,...(m.promotion?{promotion:m.promotion}:{})})):[]};
    delete result.fen;delete result.captured;delete result.abilities;result.actions=[];
    result.lastEvent=s.lastEvent?.type==='scan'&&s.lastEvent.color===color?s.lastEvent:null;
  }
  return result;
}
async function load(db,id,now){const row=await db.prepare('SELECT * FROM arena_rooms WHERE id=?1').bind(id).first();if(!row)fail(404,'Diesen Raum gibt es nicht. Prüfe deinen Einladungslink.');if(row.expires_at<=now)fail(410,'Dieser Raum ist abgelaufen. Erstelle eine neue Partie.');return row}
async function readBody(request){if(+(request.headers.get('Content-Length')||0)>4096)fail(413,'Die Anfrage ist zu groß.');const text=await request.text();if(text.length>4096)fail(413,'Die Anfrage ist zu groß.');try{return JSON.parse(text)}catch{fail(400,'Die Anfrage ist ungültig.')}}
async function update(db,row,state,guestHash=row.guest_hash,now=Date.now()){
  syncBotTimers(state,now);
  const r=await db.prepare('UPDATE arena_rooms SET state=?1,revision=revision+1,guest_hash=?2 WHERE id=?3 AND revision=?4').bind(JSON.stringify(state),guestHash,row.id,row.revision).run();
  if(r.meta.changes!==1)fail(409,'Das Brett hat sich inzwischen geändert. Es wird aktualisiert.');return {...row,state:JSON.stringify(state),revision:row.revision+1,guest_hash:guestHash};
}
async function handleMultiRoom(request,row,operation,db,now,respond){
  const state=JSON.parse(row.state),ids=seatIds(state.mode);
  if(!operation&&request.method==='GET'&&!request.headers.get('X-Arena-Token'))return respond({room:row.id,mode:state.mode,duration:state.duration,host:hostName(row,state),phase:state.phase,full:ids.every(id=>state.players[id]!==null),players:state.players,availableSeats:ids.filter(id=>state.players[id]===null),expiresAt:row.expires_at});
  if(operation==='join'&&request.method==='POST'){
    const body=await readBody(request),tokenHash=await hash(validToken(body.token));
    const existing=ids.find(id=>state.seatHashes[id]===tokenHash);if(existing)return respond(publicState(row,existing,now));
    if(state.phase!=='waiting')fail(409,'Diese Partie nimmt keine weiteren Spieler auf.');
    const available=ids.filter(id=>state.players[id]===null),seat=body.seat||available[0];
    if(!available.length)fail(409,'Dieser Raum ist voll.');
    if(!ids.includes(seat))fail(400,'Wähle einen gültigen Platz.');
    if(!available.includes(seat))fail(409,'Dieser Platz wurde inzwischen vergeben. Lade die Einladung erneut.');
    state.players[seat]=cleanName(body.name);state.seatHashes[seat]=tokenHash;
    if(ids.every(id=>state.players[id]!==null)){state.phase='playing';state.turnStartedAt=now}
    row=await update(db,row,state,row.guest_hash,now);return respond(publicState(row,seat,now));
  }
  const tokenHash=await hash(validToken(request.headers.get('X-Arena-Token'))),seat=ids.find(id=>state.seatHashes[id]===tokenHash);
  if(!seat)fail(403,'Du hast keinen Spielplatz in diesem Raum. Nutze deinen ursprünglichen Browser.');
  if(!operation&&request.method==='GET'){
    if(settleClock(state,now)){try{row=await update(db,row,state,row.guest_hash,now)}catch(error){if(error.status!==409)throw error;row=await load(db,row.id,now)}}
    return respond(publicState(row,seat,now));
  }
  if(operation==='actions'&&request.method==='POST'){
    const body=await readBody(request);if(typeof body.id!=='string'||!/^[a-f0-9-]{36}$/.test(body.id))fail(400,'Die Zugkennung ist ungültig.');if(['rematch','cancel-rematch'].includes(body.action?.type)){const result=await commitRematch(db,row,body,tokenHash,now);return respond(publicState(result.row,result.seat,now))}
    if(received(state,body,tokenHash,seat))return respond(publicState(row,seat,now));checkRound(state,body);
    if(body.revision!==row.revision)fail(409,'Das Brett wurde aktualisiert. Prüfe deinen Zug noch einmal.');
    if(!settleClock(state,now))applyRecorded(state,seat,body.action,body.id,now);
    state.receipts.push({id:body.id,color:seat,actor:tokenHash});state.receipts=state.receipts.slice(-12);row=await update(db,row,state,row.guest_hash,now);return respond(publicState(row,seat,now));
  }
  fail(405,'Diese Methode ist nicht erlaubt.');
}
async function handleExtraRoom(request,row,operation,db,now,respond){
  let state=JSON.parse(row.state);const ids=extraSeats(state.mode);
  if(!operation&&request.method==='GET'&&!request.headers.get('X-Arena-Token'))return respond({room:row.id,mode:state.mode,extra:true,duration:state.duration,host:hostName(row,state),phase:state.phase,full:ids.every(id=>state.players[id]!==null),players:state.players,availableSeats:ids.filter(id=>state.players[id]===null),expiresAt:row.expires_at});
  if(operation==='join'&&request.method==='POST'){
    const body=await readBody(request),tokenHash=await hash(validToken(body.token)),existing=ids.find(id=>state.extra.seatHashes[id]===tokenHash);if(existing)return respond(publicState(row,existing,now));
    if(state.phase!=='waiting')fail(409,'Diese Partie nimmt keine weiteren Spieler auf.');
    const available=ids.filter(id=>state.players[id]===null),seat=body.seat||available[0];if(!available.length||!available.includes(seat))fail(409,'Dieser Platz wurde inzwischen vergeben.');
    state.players[seat]=cleanName(body.name);state.extra.seatHashes[seat]=tokenHash;if(ids.every(id=>state.players[id]!==null)){state.phase='playing';state.turnStartedAt=now}
    row=await update(db,row,state,row.guest_hash,now);return respond(publicState(row,seat,now));
  }
  const tokenHash=await hash(validToken(request.headers.get('X-Arena-Token'))),seat=ids.find(id=>state.extra.seatHashes[id]===tokenHash);if(!seat)fail(403,'Du hast keinen Spielplatz in diesem Raum.');
  if(!operation&&request.method==='GET'){
    if(settleClock(state,now)){try{row=await update(db,row,state,row.guest_hash,now)}catch(error){if(error.status!==409)throw error;row=await load(db,row.id,now)}}
    return respond(publicState(row,seat,now));
  }
  if(operation==='actions'&&request.method==='POST'){
    const body=await readBody(request);if(typeof body.id!=='string'||!/^[a-f0-9-]{36}$/.test(body.id)||!Number.isInteger(body.revision)||body.revision<0)fail(400,'Die Zugkennung ist ungültig.');if(['rematch','cancel-rematch'].includes(body.action?.type)){const result=await commitRematch(db,row,body,tokenHash,now);return respond(publicState(result.row,result.seat,now))}
    for(let attempt=0;attempt<4;attempt++){
      state=JSON.parse(row.state);if(received(state,body,tokenHash,seat))return respond(publicState(row,seat,now));checkRound(state,body);
      if(body.revision>row.revision||!['realtime','tandem'].includes(state.mode)&&body.revision!==row.revision)fail(409,'Das Brett wurde aktualisiert. Prüfe deinen Zug.');
      if(!settleClock(state,now))applyRecorded(state,seat,body.action,body.id,now);
      state.receipts.push({id:body.id,color:seat,actor:tokenHash});state.receipts=state.receipts.slice(-64);
      try{row=await update(db,row,state,row.guest_hash,now);return respond(publicState(row,seat,now))}catch(error){if(error.status!==409||attempt===3)throw error;row=await load(db,row.id,now)}
    }
  }
  fail(405,'Diese Methode ist nicht erlaubt.');
}
export async function handleArena(request,env,{now=Date.now()}={}){
  const origin=request.headers.get('Origin');const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type,X-Arena-Token','Access-Control-Max-Age':'600'};
  if(origin&&ORIGINS.has(origin))headers['Access-Control-Allow-Origin']=origin;
  const respond=async(data,status=200)=>{if(data.room&&data.you){try{data.pings=await listPings(env.DB,data.room,data,data.you,now)}catch{data.pings=[]}}return new Response(JSON.stringify(data),{status,headers})};
  try{
    if(origin&&!ORIGINS.has(origin))fail(403,'Diese Herkunft ist nicht freigegeben.');
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    const path=new URL(request.url).pathname.replace(/^\/api/,'');
    if(request.method==='GET'&&(path==='/'||path==='/health'))return respond({service:'arena-rooms',version:11,modes:[...MODES],bots:Object.keys(BOT_LEVELS),botVersion:2,replayVersion:1,pingVersion:1,seatSelection:true,ok:true});
    const db=env.DB;if(!db)fail(503,'Der Spielserver wird gerade vorbereitet. Bitte versuche es gleich erneut.');
    if(path==='/rooms'&&request.method==='POST'){
      const body=await readBody(request),token=validToken(body.token),hostHash=await hash(token);
      if(!MODES.has(body.mode)||![180,300,600,900].includes(body.duration))fail(400,'Wähle einen verfügbaren Online-Modus und eine gültige Bedenkzeit.');
      const previous=await db.prepare('SELECT * FROM arena_rooms WHERE host_hash=?1').bind(hostHash).first();if(previous&&previous.expires_at>now)return respond(publicState(previous,seatFor(previous,JSON.parse(previous.state),hostHash),now));
      const ip=request.headers.get('CF-Connecting-IP')||request.headers.get('oai-authenticated-user-id')||'shared';const key=await hash(`${ip}:${Math.floor(now/3600000)}`);
      const limit=await db.prepare('INSERT INTO arena_limits (key,n,expires_at) VALUES (?1,1,?2) ON CONFLICT(key) DO UPDATE SET n=n+1 RETURNING n').bind(key,now+3600000).first();if(limit.n>30)fail(429,'Zu viele neue Räume. Bitte probiere es später erneut.');
      await db.batch([db.prepare('DELETE FROM arena_rooms WHERE expires_at<?1').bind(now),db.prepare('DELETE FROM arena_limits WHERE expires_at<?1').bind(now)]);
      if(body.mode==='three'&&body.boardLayout!==undefined&&!Object.hasOwn(THREE_LAYOUTS,body.boardLayout))fail(400,'Diese Brettform gibt es nicht.');
      const id=roomCode(),state=initialState(cleanName(body.name),body.mode,body.duration,['hex-v1','three-v1'].includes(body.geometry)?body.geometry:'cross',body.powersVersion);if(state.multi)state.seatHashes.p0=hostHash;if(state.extra)state.extra.seatHashes.p0=hostHash;if(state.multi?.geometry==='three-v1')state.multi.layout=body.boardLayout||'hexagon';
      if(body.lobby===true){state.lobby=true;state.roomReady=[];if(!state.multi&&!state.extra)state.seatHashes={w:hostHash}}
      await db.prepare('INSERT INTO arena_rooms (id,host_hash,state,revision,expires_at,seen_w,seen_b) VALUES (?1,?2,?3,0,?4,?5,0)').bind(id,hostHash,JSON.stringify(state),now+TTL,now).run();
      return respond(publicState({id,host_hash:hostHash,guest_hash:null,state:JSON.stringify(state),revision:0,expires_at:now+TTL,seen_w:now,seen_b:0},(state.multi||state.extra)?'p0':'w',now),201);
    }
    const match=/^\/rooms\/([A-HJ-NP-Z2-9]{10})(?:\/(join|actions|pings))?$/.exec(path);if(!match)fail(404,'Diese Adresse gibt es nicht.');
    const [,id,operation]=match;let row=await load(db,id,now);
    if(operation==='pings'){
      if(request.method!=='POST')fail(405,'Diese Methode ist nicht erlaubt.');
      const state=JSON.parse(row.state),actor=await hash(validToken(request.headers.get('X-Arena-Token'))),seat=seatFor(row,state,actor);if(!seat)fail(403,'Du hast keinen Spielplatz in diesem Raum.');
      return respond({pings:await sendPing(db,id,state,seat,await readBody(request),now)});
    }
    if(!operation&&request.method==='GET'&&Object.keys(JSON.parse(row.state).bots||{}).length&&request.headers.get('X-Arena-Token')){
      const actor=await hash(validToken(request.headers.get('X-Arena-Token')));
      for(let attempt=0;attempt<3;attempt++){
        const s=JSON.parse(row.state),seat=seatFor(row,s,actor);if(!seat)fail(403,'Du hast keinen Spielplatz in diesem Raum.');
        if(s.lobby||!['playing','drafting'].includes(s.phase))return respond(publicState(row,seat,now));
        const expired=settleClock(s,now);let changed=expired;
        if(!expired){syncBotTimers(s,now);const bot=activeBotSeats(s).sort((a,b)=>s.botTimers[a]-s.botTimers[b]).find(id=>s.botTimers[id]<=now);
          if(bot){
            // Separate evaluation and application so each request has a bounded CPU workload.
            if(s.botPlan?.seat===bot&&s.botPlan.version===2){
              try{const event=crypto.randomUUID(),action=s.botPlan.action;applyRecorded(s,bot,action,event,now);delete s.botTimers[bot]}
              catch(error){if(![400,409].includes(error.status))throw error}
              delete s.botPlan;changed=true;
            }else {const action=chooseBotAction(s,bot,now);if(action){s.botPlan={seat:bot,action,version:2};changed=true}}
          }
        }
        if(!changed)return respond(publicState(row,seat,now));
        try{row=await update(db,row,s,row.guest_hash,now);return respond(publicState(row,seatFor(row,s,actor),now))}catch(error){if(error.status!==409||attempt===2)throw error;row=await load(db,id,now)}
      }
    }
    const lobbyResponse=await handleLobby(request,row,operation,db,now,respond);if(lobbyResponse)return lobbyResponse;
    if(JSON.parse(row.state).extra)return await handleExtraRoom(request,row,operation,db,now,respond);
    if(JSON.parse(row.state).multi)return await handleMultiRoom(request,row,operation,db,now,respond);
    if(!operation&&request.method==='GET'&&!request.headers.get('X-Arena-Token')){const s=JSON.parse(row.state);return respond({room:id,mode:s.mode,duration:s.duration,host:hostName(row,s),phase:s.phase,full:Object.values(s.players).every(Boolean),expiresAt:row.expires_at})}
    if(operation==='join'&&request.method==='POST'){
      const body=await readBody(request),guestHash=await hash(validToken(body.token));
      const existing=seatFor(row,JSON.parse(row.state),guestHash);if(existing)return respond(publicState(row,existing,now));
      if(row.guest_hash)fail(409,'Dieser Raum ist schon voll. Nutze deinen ursprünglichen Browser zum Wiederbeitritt.');
      const state=JSON.parse(row.state);if(state.phase!=='waiting')fail(409,'Diese Partie nimmt keine weiteren Spieler auf.');state.players.b=cleanName(body.name);state.phase=state.mode==='draft'?'drafting':'playing';state.turnStartedAt=state.phase==='playing'?now:null;
      row=await update(db,row,state,guestHash,now);await db.prepare('UPDATE arena_rooms SET seen_b=?1 WHERE id=?2').bind(now,id).run();row.seen_b=now;return respond(publicState(row,'b',now));
    }
    const tokenHash=await hash(validToken(request.headers.get('X-Arena-Token'))),color=seatFor(row,JSON.parse(row.state),tokenHash);if(!color)fail(403,'Du hast keinen Spielplatz in diesem Raum. Öffne deinen ursprünglichen Einladungslink auf demselben Gerät.');
    if(!operation&&request.method==='GET'){
      const column=color==='w'?'seen_w':'seen_b';if(now-row[column]>8000){await db.prepare(`UPDATE arena_rooms SET ${column}=?1 WHERE id=?2 AND ${column}<?3`).bind(now,id,now-8000).run();row[column]=now}
      const state=JSON.parse(row.state);if(settleClock(state,now)){try{row=await update(db,row,state,row.guest_hash,now)}catch(error){if(error.status!==409)throw error;row=await load(db,id,now)}}
      return respond(publicState(row,color,now));
    }
    if(operation==='actions'&&request.method==='POST'){
      const body=await readBody(request),state=JSON.parse(row.state);
      if(typeof body.id!=='string'||!/^[a-f0-9-]{36}$/.test(body.id))fail(400,'Die Zugkennung ist ungültig.');if(['rematch','cancel-rematch'].includes(body.action?.type)){const result=await commitRematch(db,row,body,tokenHash,now);return respond(publicState(result.row,result.seat,now))}
      if(received(state,body,tokenHash,color))return respond(publicState(row,color,now));checkRound(state,body);
      if(body.revision!==row.revision)fail(409,'Das Brett wurde aktualisiert. Bitte prüfe deinen Zug noch einmal.');
      if(!settleClock(state,now))applyRecorded(state,color,body.action,body.id,now);
      state.receipts.push({id:body.id,color,actor:tokenHash});state.receipts=state.receipts.slice(-12);row=await update(db,row,state,row.guest_hash,now);
      return respond(publicState(row,color,now));
    }
    fail(405,'Diese Methode ist nicht erlaubt.');
  }catch(error){return respond({error:error.status?error.message:'Der Spielserver konnte die Anfrage gerade nicht verarbeiten.'},error.status||500)}
}
