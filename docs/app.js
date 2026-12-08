import {openIntro,introSeen} from './mode-intro.js?v=review-1';
import {localRecording} from './recording.js?v=review-1';
import {initCardTilt} from './card-tilt.js';
import {visibleOwnMove} from './piece-motion.js?v=review-1';
import {RoomLobby} from './room-lobby.js?v=review-1';
import {MatchResults} from './results.js?v=review-1';
import {ExtraGames} from './extra.js?v=review-1';
import {materialState,materialHTML,standardPlan,renderRematch,renderPremove,markPremove} from './match-tools.js?v=party-2';
import {isExtra} from './extra-rules.js?v=party-2';
import {initHomeScreen,updateHomeScreen} from './home-screen.js?v=party-2';
import {Chess,MODES,NAMES,COLORS,swapPosition,draftFen,visibleSquares,pieceSVG,PORTAL_LAYOUTS,powerPosition,portalMoves,scanSquares} from './game.js?v=party-2';
import {POWERS,freshPowers,readyPower,spendPower,rechargePower} from './abilities.js';
import {FogBoard,powerControls,draftControls} from './duel-views.js';
import {ArenaMotion} from './motion.js?v=party-2';
import {OnlineRoom,ONLINE_MODES,createRoom,joinRoom,roomRequest,savedSeat,lastSeat} from './online.js?v=party-2';
import {Multiplayer} from './multiplayer.js?v=review-1';
import {applyArenaSkin} from './arena-skins.js';
import {isMulti} from './multiplayer-rules.js?v=party-2';
let multiplayer,extraGames,roomLobby;
const $=s=>document.querySelector(s);
const motion=new ArenaMotion();
initCardTilt();
let drag=null,suppressDragClick=0;
let playLocation='online',onlineRoom=null,onlineState=null,onlineRevision=-1,onlineEventId=null;
const icon=(name)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${{help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4M12 16h.01"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',swap:'<path d="M3 8h17l-4-4M21 16H4l4 4"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v7l4 2"/>',undo:'<path d="m8 5-5 5 5 5M3 10h10c9 0 9 10 0 10"/>',flip:'<path d="M5 8a8 8 0 0 1 14-2l2 3M21 4v5h-5M19 16a8 8 0 0 1-14 2l-2-3M3 20v-5h5"/>',restart:'<path d="M20 10a8 8 0 1 0-1 8M20 4v6h-6"/>'}[name]||''}</svg>`;
for(const [id,name]of Object.entries({help:'help',rules:'info',undo:'undo',flip:'flip',restart:'restart'}))$('#'+id).innerHTML=icon(name);
let chess=new Chess(),mode='powers',selected=null,swapFirst=null,swapping=false,flipped=false,started=false,ended=null,covered=false;
const freshAbilities=freshPowers;
let onlineDraftArmy=[];
let sideRenderKey='';
let clocks={w:300,b:300},duration=300,abilities=freshAbilities(),players={w:'Weiß',b:'Schwarz'},actions=[],snapshots=[],plies=0,chaosText='Die Portale sind geöffnet.';
let inGame=false,hasGame=false,lobbyMode='powers',lobbyDuration=300,targetPower=null,recallType=null,portalIndex=0,captured={w:[],b:[]},scouts={w:true,b:true},revealed=[];
let tick=performance.now(),toastTimer,localReplayCache;
$('#online-panel').insertAdjacentHTML('beforebegin','<button class="subtle-button arena-lobby-button" id="duel-room-lobby" hidden>Raum-Lobby / Modus wechseln</button>');$('#duel-room-lobby').onclick=()=>roomLobby.activate(onlineRoom.seat,onlineState);
const modal=$('#modal');
const duelResults=new MatchResults({view:$('#game-view'),anchor:$('.board-card .board-wrap'),openModal,closeModal,onRematch:localRematch,onLobby:()=>roomLobby.activate(onlineRoom.seat,onlineState)});
function escapeText(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function notify(message){$('#toast').textContent=message;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,3600)}
function openModal(html){$('#modal-content').innerHTML=html;if(!modal.open)modal.showModal()}
function closeModal(){modal.close();tick=performance.now()}
$('#close-modal').onclick=closeModal;modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal()}});modal.addEventListener('close',()=>tick=performance.now());
function saveSnapshot(){snapshots.push({fen:chess.fen(),clocks:{...clocks},abilities:structuredClone(abilities),actions:structuredClone(actions),plies,started,chaosText,portalIndex,captured:structuredClone(captured),scouts:{...scouts},revealed:[...revealed]})}
function showGame(){roomLobby?.hide();extraGames?.hide();multiplayer?.hide();cancelDrag();motion.cancel();inGame=true;$('#home-view').hidden=true;$('#game-view').hidden=false;$('#nav-home').removeAttribute('aria-current');document.body.classList.remove('in-menu');tick=performance.now();window.scrollTo({top:0,behavior:'instant'})}
function showHome(){roomLobby?.hide();duelResults.hide();onlineRoom?.cancelPremove();selected=null;extraGames?.hide();multiplayer?.hide();cancelDrag();motion.cancel();inGame=false;$('#home-view').hidden=false;$('#game-view').hidden=true;$('#nav-home').setAttribute('aria-current','page');document.body.classList.add('in-menu');$('#resume-game').hidden=!hasGame&&!multiplayer?.active&&!extraGames?.active&&!roomLobby?.active;renderLobby();window.scrollTo({top:0,behavior:'instant'});motion.enter('#home-view')}
function newGame(newMode=mode,fen){localReplayCache=null;roomLobby?.stop();duelResults.reset();extraGames?.stop();multiplayer?.stop();detachOnline();chess=new Chess(fen);mode=newMode;lobbyMode=newMode;selected=null;swapFirst=null;swapping=false;targetPower=null;recallType=null;started=false;ended=null;covered=false;clocks={w:duration,b:duration};abilities=freshAbilities();actions=[];snapshots=[];plies=0;portalIndex=0;captured={w:[],b:[]};scouts={w:true,b:true};revealed=[];flipped=false;chaosText='Die Portale sind geöffnet.';tick=performance.now();hasGame=true;showGame();render();motion.start()}
function legalMoves(){return mode==='chaos'?portalMoves(chess,PORTAL_LAYOUTS[portalIndex]):chess.moves({verbose:true})}
function timeText(seconds){const n=Math.max(0,Math.ceil(seconds));return `${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`}
function renderClocks(){for(const color of ['w','b']){const el=$(color==='w'?'#white-clock':'#black-clock');el.textContent=timeText(clocks[color]);el.classList.toggle('low',clocks[color]<30)}}
function kingSquare(){return chess.board().flat().find(p=>p?.type==='k'&&p.color===chess.turn())?.square}
function renderBoard(){
  const fog=mode==='fog'&&!ended,visible=fog?new Set(onlineState?.fog?onlineState.fog.visible:[...visibleSquares(chess),...revealed]):null;
  const files=flipped?[...'hgfedcba']:[...'abcdefgh'],ranks=flipped?[1,2,3,4,5,6,7,8]:[8,7,6,5,4,3,2,1];
  const possible=selected&&!swapping&&!targetPower?(onlineRoom?.canQueue?standardPlan(selected,chess.get(selected)).map(to=>({to})):legalMoves().filter(m=>m.from===selected)):[];
  const last=[...actions].reverse().find(a=>a.from),check=chess.isCheck()?kingSquare():null;
  $('#board').innerHTML=ranks.map(rank=>files.map(file=>{
    const square=file+rank,piece=preparingDraft()?draftPreviewPiece(square):chess.get(square),isVisible=!fog||(!covered&&visible.has(square));
    const powerTarget=!ended&&((['teleport','advance'].includes(targetPower)&&selected&&powerPosition(chess,targetPower,selected,square))||(targetPower==='recall'&&powerPosition(chess,'recall',null,square,recallType))||(swapping&&swapFirst&&swapPosition(chess,swapFirst,square)));
    const source=mode==='powers'&&(swapping||targetPower)&&piece?.color===chess.turn()&&(targetPower==='advance'?piece.type==='p':targetPower!=='recall'&&!['p','k'].includes(piece.type));
    const pairIndex=mode==='chaos'?PORTAL_LAYOUTS[portalIndex].findIndex(pair=>pair.includes(square)):-1;
    const classes=['square',('abcdefgh'.indexOf(file)+rank)%2===1?'dark':'',mode==='draft'&&(rank<=2||rank>=7)?'arena-deploy':'',!isVisible?'fogged':'',selected===square?'selected':'',swapFirst===square?'swap-picked':'',possible.some(m=>m.to===square)||powerTarget?'legal':'',(!fog&&last&&(last.from===square||(last.exit||last.to)===square))?'last':'',check===square&&isVisible?'check':'',pairIndex>=0?'portal portal-'+pairIndex:'',revealed.includes(square)?'scanned':'',targetPower==='scan'?'scan-target':''].join(' ');
    const label=isVisible?`${square}${piece?`, ${COLORS[piece.color]} ${NAMES[piece.type]}`:', leer'}`:`${square}, im Nebel`;
    return `<button class="${classes}${source?' power-source':''}${powerTarget?' legal power-target':''}" data-square="${square}" aria-label="${label}${pairIndex>=0?`, Portal ${pairIndex===0?'A':'B'}`:''}${powerTarget?', Fähigkeitsziel':''}" aria-pressed="${selected===square||swapFirst===square}">${pairIndex>=0?`<span class="portal-vortex" aria-hidden="true"><i></i><i></i><i></i></span><span class="portal-marker" aria-hidden="true">${pairIndex===0?'A':'B'}</span>`:''}${isVisible&&piece?pieceSVG(piece.type,piece.color):''}</button>`;
  }).join('')).join('');
  $('#ranks').innerHTML=ranks.map(r=>`<span>${r}</span>`).join('');$('#files').innerHTML=files.map(f=>`<span>${f}</span>`).join('');
  $('#board-cover').hidden=!covered;$('#handoff-title').textContent=`${players[chess.turn()]} ist dran.`;
  applyArenaSkin($('#board'),mode,{energy:abilities[onlineState?.you||chess.turn()].energy});
  markPremove($('#board'),onlineRoom,'[data-square]',el=>el.dataset.square);motion.figures.refresh();
}
function preparingDraft(){return mode==='draft'&&onlineState&&['waiting','drafting'].includes(onlineState.phase)}
function draftPreviewPiece(square){const color=onlineState.you,back=color==='w'?'1':'8',pawns=color==='w'?'2':'7';if(square[1]===pawns)return {type:'p',color};if(square[1]!==back)return null;if(square[0]==='e')return {type:'k',color};const i='abcdfgh'.indexOf(square[0]);return onlineDraftArmy[i]?{type:onlineDraftArmy[i],color}:null}
function renderOnlineDraft(){
  const s=onlineState,canChoose=onlineRoom.connected&&!onlineRoom.busy&&!s.draft.own;
  $('#mode-content').innerHTML=draftControls(onlineDraftArmy,s.you,{locked:!!s.draft.own,canChoose,otherReady:s.draft.ready[s.you==='w'?'b':'w']});
  const redraw=()=>{renderSide();renderBoard()};
  for(const button of document.querySelectorAll('[data-online-pick]'))button.onclick=()=>{onlineDraftArmy.push(button.dataset.onlinePick);redraw()};
  if($('#online-draft-standard'))$('#online-draft-standard').onclick=()=>{onlineDraftArmy=['r','n','b','q','b','n','r'];redraw()};
  if($('#online-draft-undo'))$('#online-draft-undo').onclick=()=>{onlineDraftArmy.pop();redraw()};
  if($('#online-draft-lock'))$('#online-draft-lock').onclick=()=>onlineRoom.command({type:'draft',army:[...onlineDraftArmy]});
}
function renderSide(){
  const m=MODES[mode];$('#game-mode-title').textContent=m.name;$('#side-title').textContent=m.name;
  const owner=onlineState?.you||chess.turn(),current=abilities[owner],disabled=!!ended||covered||(onlineRoom&&!canOnlinePlay());
  const key=JSON.stringify([mode,owner,current,disabled,swapping,targetPower,captured[owner],scouts[owner],chess.isCheck(),duration,!!onlineRoom,onlineRoom?.connected,onlineRoom?.busy,onlineState?.phase,onlineState?.draft,onlineDraftArmy]);
  if(key===sideRenderKey)return;sideRenderKey=key;
  if(mode==='powers'){
    $('#mode-content').innerHTML=powerControls(current,{active:swapping?'swap':targetPower,disabled,inCheck:owner===chess.turn()&&chess.isCheck(),noRecall:!captured[owner].some(t=>['r','b','n'].includes(t))});
    for(const b of document.querySelectorAll('[data-ability]'))b.onclick=()=>activatePower(b.dataset.ability);
    if($('#cancel-power'))$('#cancel-power').onclick=()=>{swapping=false;targetPower=null;selected=null;swapFirst=null;render()};
  }
  else if(mode==='chaos')$('#mode-content').innerHTML=`<div class="portal-legend"><div><i class="portal-swatch a">A</i><span>${PORTAL_LAYOUTS[portalIndex][0].join(' ↔ ')}</span></div><div><i class="portal-swatch b">B</i><span>${PORTAL_LAYOUTS[portalIndex][1].join(' ↔ ')}</span></div></div><div class="mode-info"><strong>Portalwechsel in ${6-plies%6} Zügen</strong>${escapeText(chaosText)}</div>`;
  else if(mode==='fog')$('#mode-content').innerHTML=`<div class="mode-info">Decke ein Gebiet von bis zu neun Feldern für diesen Zug auf.<button class="subtle-button radar-button ${targetPower==='scan'?'engaged':''}" id="scan-power" ${disabled||!scouts[owner]?'disabled':''}>${!scouts[owner]?'Aufklärung genutzt':targetPower==='scan'?'Abbrechen':'Aufklärung einsetzen'}</button></div>`;
  else if(preparingDraft())renderOnlineDraft();
  else if(mode==='draft')$('#mode-content').innerHTML='<div class="mode-info">Deine gewählte Armee steht bereit. Die Rochade ist in diesem Modus deaktiviert.</div>';
  else $('#mode-content').innerHTML='';
  if($('#scan-power'))$('#scan-power').onclick=()=>{targetPower=targetPower==='scan'?null:'scan';selected=null;render();if(targetPower)notify('Wähle das Zentrum deiner Aufklärung auf dem Brett.')};
  $('#match-time').textContent=`${duration/60} Min. · Ohne Wertung`;if(onlineRoom)$('.local-label').textContent='Online';else $('.local-label').textContent='An einem Gerät';
}
function renderHistory(){
  $('#move-count').textContent=`${plies} ${plies===1?'Zug':'Züge'}`;
  if(mode==='fog'&&!ended){$('#move-list').innerHTML='<p class="fog-message">Im Nebel bleibt auch der Verlauf verborgen.</p>';return}
  $('#move-list').innerHTML=actions.length?actions.map(a=>a.special?`<div class="move-item special">${escapeText(a.special)}</div>`:`<div class="move-item"><span class="move-num">${Math.ceil(a.number/2)}${a.color==='b'?'…':'.'}</span><span class="move-notation">${escapeText(a.san)}</span><span>${COLORS[a.color]}</span></div>`).join(''):'<p class="empty-history">Noch keine Züge</p>';
  $('#move-list').scrollTop=$('#move-list').scrollHeight;
}
function render(){
  document.body.dataset.mode=mode;
  for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-selected',b.dataset.mode===mode?'true':'false');
  $('#white-name').textContent=players.w;$('#black-name').textContent=players.b;
  for(const color of ['w','b']){const prefix=color==='w'?'white':'black',active=chess.turn()===color&&!ended&&(!onlineRoom||onlineState?.phase==='playing');$('#'+prefix+'-player').classList.toggle('active',active);$('#'+prefix+'-turn').textContent=active?'Am Zug':''}
  $('#status').textContent=ended|| (targetPower==='teleport'?(selected?'Wähle ein freies Zielfeld.':'Wähle deinen Offizier für den Teleport.'):targetPower==='advance'?(selected?'Wähle ein markiertes Feld vor deinem Bauern.':'Wähle deinen Bauern für den Vorstoß.'):targetPower==='recall'?'Wähle ein freies Feld deiner ersten zwei Reihen.':targetPower==='scan'?'Wähle ein Gebiet für die Aufklärung.':swapping?(swapFirst?'Jetzt den zweiten Offizier wählen.':'Wähle den ersten Offizier.'):(chess.isCheck()?`${players[chess.turn()]} steht im Schach.`:(!started?'Weiß beginnt.':`${players[chess.turn()]} ist am Zug.`)));
  $('#undo').disabled=!!onlineRoom||!snapshots.length;renderClocks();renderBoard();renderSide();renderHistory();renderOnlinePanel();renderMatchTools();
}
function localRematch(){closeModal();players={w:players.b,b:players.w};if(mode==='draft')startDraft();else newGame(mode)}
function localReplay(){
 if(!ended)return undefined;const key=chess.fen()+':'+snapshots.length+':'+ended;if(localReplayCache?.key===key)return localReplayCache.replay;
 const states=[...snapshots,{fen:chess.fen(),abilities,actions,plies,portalIndex}].map((s,i)=>{const a=s.actions.at(-1)||{};return {...s,mode,phase:'playing',turn:s.fen.split(' ')[1],lastEvent:{...a,id:'local-'+i,type:a.from?'move':'special'}}});states.at(-1).phase='finished';if(ended.includes('Zeit'))states.at(-1).lastEvent={type:'timeout'};
 const replay=localRecording(states,mode);localReplayCache={key,replay};return replay;
}
function renderMatchTools(){
  const material=materialState(onlineState||{mode,fen:chess.fen(),phase:ended?'finished':'playing',you:chess.turn(),concealed:covered});
  for(const [id,prefix]of [['w','white'],['b','black']]){const parent=$('#'+prefix+'-player .player-meta');let el=parent.querySelector('.material-holder');if(!el){el=document.createElement('div');el.className='material-holder';parent.append(el)}el.innerHTML=materialHTML(material,id)}
  const lobbyButton=$('#duel-room-lobby');if(lobbyButton)lobbyButton.hidden=!onlineRoom||!['waiting','finished'].includes(onlineState?.phase);const panel=$('#duel-rematch');if(onlineRoom)renderRematch(panel,onlineState,onlineRoom);else{panel.hidden=!ended;if(ended){panel.innerHTML='<button class="primary" id="local-rematch">Rematch</button>';$('#local-rematch').onclick=localRematch}delete panel.dataset.key}
  renderPremove($('#duel-premove'),onlineRoom,()=>{selected=null;onlineRoom.cancelPremove()});
  duelResults.update(onlineState||{mode,phase:ended?'finished':'playing',winner:ended&&!ended.startsWith('Remis')?(chess.turn()==='w'?'b':'w'):null,ended,players,replay:localReplay()},onlineRoom);
}

function checkEnd(){const noMoves=mode==='chaos'?!legalMoves().length:chess.moves().length===0;if(noMoves&&chess.isCheck())ended=`${players[chess.turn()==='w'?'b':'w']} gewinnt durch Schachmatt.`;else if(noMoves)ended='Remis durch Patt.';else if(chess.isInsufficientMaterial())ended='Remis: zu wenig Material.';else if(chess.isThreefoldRepetition())ended='Remis durch dreifache Wiederholung.';else if(chess.isDraw())ended='Remis.';if(ended)covered=false}
function runChaos(){portalIndex=(portalIndex+1)%PORTAL_LAYOUTS.length;chaosText='Die Portale sind gewandert. Plane deinen nächsten Sprung.';actions.push({special:chaosText});notify(chaosText)}
function afterTurn(){started=true;selected=null;swapFirst=null;swapping=false;targetPower=null;recallType=null;revealed=[];tick=performance.now();if(mode==='chaos'&&plies%6===0)runChaos();checkEnd();if(mode==='fog'&&!ended){covered=true;flipped=chess.turn()==='b'}render();if(mode==='chaos'&&plies%6===0){const generation=motion.generation;setTimeout(()=>{if(inGame&&generation===motion.generation)motion.shift()},900)}}
function performMove(from,to,promotion='q'){if(onlineRoom){if(canOnlinePlay())onlineRoom.command({type:'move',from,to,promotion});return}const before=motion.snapshot();const variant=mode==='chaos'?legalMoves().find(m=>m.from===from&&m.to===to&&(!m.promotion||m.promotion===promotion)):null;if(mode==='chaos'&&!variant){notify('Dieser Portalzug würde deinen König gefährden.');return}saveSnapshot();let move;try{move=chess.move({from,to,promotion})}catch{snapshots.pop();notify('Dieser Zug ist nicht möglich.');return}if(move.captured)captured[move.color==='w'?'b':'w'].push(move.captured);if(variant?.transported){chess.load(variant.fen);notify(`Portal ${to} → ${variant.exit}`)}if(mode==='powers')rechargePower(abilities[move.color]);plies++;actions.push({number:plies,from:move.from,to:move.to,exit:variant?.exit,san:move.san+(variant?.transported?` ↝ ${variant.exit}`:''),color:move.color});afterTurn();if(!covered)motion.slide(before,from,variant?.exit||to,{capture:!!move.captured,portalEntry:variant?.transported?to:null})}
function activatePower(id){if(ended||covered||!readyPower(abilities[onlineState?.you||chess.turn()],id))return;if(onlineRoom&&!canOnlinePlay())return;if(motion.busy)return;if(chess.isCheck()){notify('Im Schach sind Fähigkeiten gesperrt. Schütze zuerst deinen König.');return}const active=id==='swap'?swapping:targetPower===id;swapping=false;targetPower=null;selected=null;swapFirst=null;if(active){render();return}if(id==='swap')swapping=true;else if(['teleport','advance'].includes(id))targetPower=id;else{const options=[...new Set(captured[chess.turn()].filter(t=>['r','b','n'].includes(t)))];openModal(`<p class="eyebrow">WIEDERKEHR · 2 ENERGIE</p><h2>Wer kommt zurück?</h2><p>Wähle einen geschlagenen eigenen Offizier.</p><div class="promotions">${options.map(t=>`<button class="promotion-option" data-recall="${t}" aria-label="${NAMES[t]} zurückholen">${pieceSVG(t,chess.turn())}</button>`).join('')}</div>`);for(const b of document.querySelectorAll('[data-recall]'))b.onclick=()=>{recallType=b.dataset.recall;targetPower='recall';closeModal();render()}}render()}
function promote(from,to){openModal(`<p class="eyebrow">BAUERNUMWANDLUNG</p><h2>Was wird aus deinem Bauern?</h2><p>Wähle eine Figur.</p><div class="promotions">${['q','r','b','n'].map(p=>`<button class="promotion-option" data-promote="${p}" aria-label="${NAMES[p]}">${pieceSVG(p,chess.turn())}</button>`).join('')}</div>`);for(const b of document.querySelectorAll('[data-promote]'))b.onclick=()=>{closeModal();performMove(from,to,b.dataset.promote)}}
function chooseSquare(sq){
  if(ended||covered||motion.busy)return;const piece=chess.get(sq);
  if(onlineRoom&&!canOnlinePlay()){
    if(!onlineRoom.canQueue)return;
    if(selected&&standardPlan(selected,chess.get(selected)).includes(sq)){onlineRoom.queuePremove({type:'move',from:selected,to:sq,promotion:'q'});selected=null;renderBoard();return}
    selected=piece?.color===onlineState.you&&selected!==sq?sq:null;renderBoard();return;
  }
  if(targetPower==='scan'){if(onlineRoom){onlineRoom.command({type:'scan',to:sq});return}saveSnapshot();revealed=scanSquares(sq);scouts[chess.turn()]=false;targetPower=null;render();motion.scan(sq);notify('Dieses Gebiet bleibt bis zum Ende deines Zuges sichtbar.');return}
  if(['teleport','recall','advance'].includes(targetPower)){
    if(piece?.color===chess.turn()&&((targetPower==='teleport'&&!['p','k'].includes(piece.type))||(targetPower==='advance'&&piece.type==='p'))){selected=sq;render();return}
    const fen=powerPosition(chess,targetPower,selected,sq,recallType);if(!fen){notify(targetPower==='teleport'&&!selected?'Wähle zuerst einen eigenen Offizier.':'Dieses Zielfeld ist nicht möglich.');return}
    if(onlineRoom){onlineRoom.command({type:targetPower,from:selected,to:sq,piece:recallType});return}
    const before=motion.snapshot(),origin=selected;saveSnapshot();const mover=chess.turn(),kind=targetPower;spendPower(abilities[mover],kind);if(kind==='recall')captured[mover].splice(captured[mover].indexOf(recallType),1);actions.push({special:`${players[mover]}: ${kind==='recall'?`${NAMES[recallType]} kehrt auf ${sq} zurück`:`${POWERS[kind].name} ${selected} → ${sq}`}`});chess.load(fen);plies++;afterTurn();if(kind==='teleport')motion.teleport(before,origin,sq);else if(kind==='advance'){motion.slide(before,origin,sq);motion.announce('Vorstoß',`${origin} → ${sq}`,'teleport')}else motion.recall(sq);return;
  }
  if(swapping){if(!piece||piece.color!==chess.turn()||['k','p'].includes(piece.type)){notify('Wähle einen eigenen Offizier — keinen König oder Bauern.');return}if(swapFirst===sq){swapFirst=null;render();return}if(!swapFirst){swapFirst=sq;render();return}const fen=swapPosition(chess,swapFirst,sq);if(!fen){notify('Dieser Tausch ist nicht möglich. Wähle verschiedene Figuren und schütze deinen König.');return}if(onlineRoom){onlineRoom.command({type:'swap',from:swapFirst,to:sq});return}const before=motion.snapshot(),origin=swapFirst;saveSnapshot();const mover=chess.turn();actions.push({special:`${players[mover]}: Figurentausch ${swapFirst} ↔ ${sq}`});chess.load(fen);spendPower(abilities[mover],'swap');plies++;afterTurn();motion.swap(before,origin,sq);return}
  if(selected===sq){selected=null;renderBoard();return}
  if(selected){const moves=legalMoves().filter(m=>m.from===selected&&m.to===sq);if(moves.length){if(moves.some(m=>m.promotion))promote(selected,sq);else performMove(selected,sq);return}}
  if(piece&&piece.color===chess.turn()){selected=sq;started=true;tick=performance.now();renderBoard()}else{selected=null;renderBoard()}
}
$('#board').addEventListener('click',event=>{if(performance.now()-suppressDragClick<400)return;const sq=event.target.closest('[data-square]')?.dataset.square;if(sq)chooseSquare(sq)});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!modal.open&&inGame){onlineRoom?.cancelPremove();selected=null;swapFirst=null;swapping=false;targetPower=null;render()}});
$('#reveal').onclick=()=>{covered=false;tick=performance.now();render();motion.enter('#board');motion.sound('scan')};
$('#flip').onclick=()=>{if(covered||motion.busy)return;motion.cancel();flipped=!flipped;renderBoard();motion.enter('#board')};
$('#undo').onclick=()=>{const s=snapshots.pop();if(!s)return;motion.cancel();chess.load(s.fen);clocks=s.clocks;abilities=s.abilities;actions=s.actions;plies=s.plies;started=s.started;chaosText=s.chaosText;portalIndex=s.portalIndex;captured=s.captured;scouts=s.scouts;revealed=s.revealed;targetPower=null;recallType=null;ended=null;selected=null;swapFirst=null;swapping=false;covered=mode==='fog';if(mode==='fog')flipped=chess.turn()==='b';tick=performance.now();render();motion.enter('#board');notify('Letzte Aktion zurückgenommen.')};
function showRules(ruleMode=inGame?mode:lobbyMode){if(extraGames?.active&&!extraGames.view.hidden){extraGames.rules(extraGames.state.mode);return}if(multiplayer?.active&&!multiplayer.view.hidden){multiplayer.rules(multiplayer.state.mode);return}const m=MODES[ruleMode],online=!!onlineRoom||playLocation==='online',rules=m.rules.map(r=>online&&r.startsWith('Die Uhr startet')?'Online startet die Uhr, sobald beide Spieler beigetreten sind.':online&&ruleMode==='fog'&&r.startsWith('Nach jedem Zug')?'Online sieht jede Seite ihre eigene Ansicht. Verdeckte Figuren bleiben auf dem Server. Die Uhr läuft ohne Übergabepause weiter.':r);if(onlineRoom&&ruleMode==='powers'&&!abilities.w.cooldowns)rules.splice(0,rules.length,'Dieser bestehende Raum verwendet die ursprünglichen Fähigkeiten: 3 Energie, jede Fähigkeit einmal pro Partie. Neue Räume verwenden aufladbare Energie, Abklingzeiten und Vorstoß.');openModal(`<p class="eyebrow">DIE SPIELREGELN</p><h2>${m.name}</h2><ul>${rules.map(r=>`<li>${r}</li>`).join('')}</ul><p class="modal-note">Alle 27 Modi sind online spielbar. Online laufen die Uhren auch im Menü und bei Verbindungsabbrüchen weiter. Im Draft beginnt die Spielzeit erst nach beiden bestätigten Armeen.</p><button class="primary" id="understood">Alles klar</button>`);$('#understood').onclick=closeModal}
$('#rules').onclick=()=>showRules();$('#help').onclick=()=>showRules();
function setupLocal(chosen=inGame?mode:lobbyMode){const setupDuration=inGame?duration:lobbyDuration;openModal(`<p class="eyebrow">${MODES[chosen].name.toUpperCase()} · NEUE PARTIE</p><h2>Wer sitzt am Brett?</h2><p>Fordert euch zu zweit an einem Gerät heraus.</p><form id="setup-form"><div class="form-grid"><label><span class="field-label">Weiße Figuren</span><input class="field" name="white" maxlength="20" value="${escapeText(players.w)}" autocomplete="off" required></label><label><span class="field-label">Schwarze Figuren</span><input class="field" name="black" maxlength="20" value="${escapeText(players.b)}" autocomplete="off" required></label></div><label class="field-label" for="setup-mode">Euer Modus</label><select class="field" id="setup-mode" name="mode">${Object.entries(MODES).map(([id,m])=>`<option value="${id}" ${id===chosen?'selected':''}>${m.name}</option>`).join('')}</select><label class="field-label" for="setup-time">Bedenkzeit pro Person</label><select class="field" id="setup-time" name="time">${[3,5,10,15].map(t=>`<option value="${t*60}" ${setupDuration===t*60?'selected':''}>${t} Minuten</option>`).join('')}</select><button class="primary" type="submit">${chosen==='draft'?'Armee zusammenstellen':'Partie starten'}</button></form><p class="modal-note">${MODES[chosen].description}</p>`);$('#setup-mode').onchange=e=>$('#setup-form button').textContent=e.target.value==='draft'?'Armee zusammenstellen':'Partie starten';$('#setup-form').onsubmit=e=>{e.preventDefault();const form=new FormData(e.target);players={w:form.get('white').trim()||'Weiß',b:form.get('black').trim()||'Schwarz'};duration=Number(form.get('time'));lobbyDuration=duration;const next=form.get('mode');const begin=()=>{closeModal();if(next==='draft')startDraft();else newGame(next)};if(introSeen(next))begin();else openIntro(next,openModal,{onDone:begin})}}
$('#new-game').onclick=()=>onlineRoom&&onlineState.phase==='finished'?roomLobby.activate(onlineRoom.seat,onlineState):setup();$('#restart').onclick=()=>setup();$('#profile').onclick=()=>setup();
function requestMode(next){if(onlineRoom){showHome();lobbyMode=next;renderLobby();notify('Wähle im Startmenü einen Modus für eine neue Partie.');return}if(next===mode)return;const apply=()=>{closeModal();if(next==='draft')startDraft();else{newGame(next);notify(`${MODES[next].name}: ein frisches Brett für euch.`)}};if(plies||started){openModal(`<p class="eyebrow">MODUS WECHSELN</p><h2>Eine neue Richtung?</h2><p>Für ${MODES[next].name} beginnt eine neue Partie. Eure aktuelle Stellung wird zurückgesetzt.</p><button class="primary" id="confirm-mode">${MODES[next].name} ausprobieren</button><button class="text-button" id="keep-game">Bei dieser Partie bleiben</button>`);$('#confirm-mode').onclick=apply;$('#keep-game').onclick=closeModal}else apply()}
for(const tab of document.querySelectorAll('[data-mode]'))tab.onclick=()=>requestMode(tab.dataset.mode);
const tabs=[...document.querySelectorAll('[role=tab]')];for(const tab of tabs)tab.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();let i=tabs.indexOf(tab);i=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[i].focus();requestMode(tabs[i].dataset.mode)}});
$('#random-mode').onclick=()=>{const other=Object.keys(MODES).filter(id=>id!==mode);requestMode(other[Math.floor(Math.random()*other.length)])};
$('#about').onclick=()=>{openModal('<p class="eyebrow">SCHACH, WEITERGEDACHT.</p><h2>Willkommen in arena.</h2><p>27 Modi, feine Linien und Raum für euren nächsten Gedanken. Online gibt es Duelle, 2v2, Three Player und Four Player sowie den 3v1-Juggernaut. Relay verwendet Schachmatt; die anderen Mehrspieler-Arenen verwenden Königsschlag. Alle 27 Modi sind online spielbar. Classic, Power Chess, Chaos, Draft und Fog of War funktionieren zusätzlich an einem Gerät. Konten und Ranglisten folgen.</p><p class="modal-note">Schachregeln: chess.js, BSD-2-Clause. Figuren: Colin M. L. Burnett, GPL 2 oder neuer. <a href="pieces/NOTICE.txt" target="_blank" rel="noopener">Bildnachweis</a> · <a href="pieces/LICENSE.txt" target="_blank" rel="noopener">Lizenz</a>.</p><p class="modal-note">Spezialzüge, Portaltransporte und Zurücknehmen starten die Zählung von Stellungswiederholungen neu. Bei lokalen Partien pausieren die Uhren im Menü und in Dialogen. Online laufen sie auf dem Server weiter.</p><button class="primary" id="lets-play">Alles klar</button>');$('#lets-play').onclick=closeModal};
function startDraft(){let stage='w',armies={w:[],b:[]};const costs={q:9,r:5,b:3,n:3};const draw=()=>{const army=armies[stage],budget=31-army.reduce((a,p)=>a+costs[p],0);openModal(`<p class="eyebrow">DRAFT · ${COLORS[stage].toUpperCase()}</p><h2>${escapeText(players[stage])},<br>stell deine Armee auf.</h2><p>Sieben Offiziere, ein König. Die Bauern stehen schon bereit.</p><div class="draft-budget"><span>${army.length} / 7 Figuren gewählt</span><strong>${budget} Punkte übrig</strong></div><div class="draft-lineup">${Array.from({length:8},(_,i)=>i===4?pieceSVG('k',stage):(army[i<4?i:i-1]?pieceSVG(army[i<4?i:i-1],stage):'<svg viewBox="0 0 60 56" aria-hidden="true"><circle cx="30" cy="30" r="2" fill="#bec5b2"/></svg>')).join('')}</div><div class="draft-pieces">${Object.entries(costs).map(([type,cost])=>`<button class="draft-piece" data-pick="${type}" aria-label="${NAMES[type]} für ${cost} Punkte" ${army.length===7||budget-cost<(6-army.length)*3?'disabled':''}>${pieceSVG(type,stage)}<span>${cost} Pkt.</span></button>`).join('')}</div><button class="primary" id="draft-next" ${army.length<7?'disabled':''}>${stage==='w'?'Weiter zu Schwarz':'Mit diesen Armeen spielen'}</button><button class="text-button" id="draft-undo" ${army.length?'':'disabled'}>Letzte Auswahl zurücknehmen</button><p class="modal-note">Dame 9 · Turm 5 · Läufer 3 · Springer 3. Keine Rochade. Die Reihen werden von links nach rechts gefüllt.</p>`);for(const b of document.querySelectorAll('[data-pick]'))b.onclick=()=>{armies[stage].push(b.dataset.pick);draw()};$('#draft-undo').onclick=()=>{armies[stage].pop();draw()};$('#draft-next').onclick=()=>{if(stage==='w'){stage='b';draw()}else{closeModal();newGame('draft',draftFen(armies.w,armies.b));notify('Eure Armeen stehen. Weiß beginnt.')}}};draw()}
const lobbyMeta={classic:{tag:'Das Original',summary:'Spiele nach den klassischen Schachregeln.',piece:'k',color:'w',feature:'Vertraute Regeln. Volle Konzentration.',detail:'Rochade, en passant und Bauernumwandlung. Für alle, die sich auf das Wesentliche konzentrieren wollen.'},powers:{tag:'3 Energie',summary:'Nutze vier Fähigkeiten mit aufladbarer Energie.',piece:'q',color:'w',feature:'Eine Fähigkeit kann alles verändern.',detail:'Nutze Figurentausch, Teleport, Wiederkehr und Bauernvorstoß. Normale Züge laden Energie auf und verkürzen die Abklingzeiten.'},chaos:{tag:'Wandernde Portale',summary:'Bewege deine Figuren durch Portale.',piece:'n',color:'b',feature:'Von d4 direkt nach f6. Warum nicht?',detail:'Zwei Portalpaare verbinden entfernte Felder. Wer hineinzieht, kommt am anderen Ende heraus. Nach drei Runden wandern die Verbindungen.'},draft:{tag:'31 Punkte',summary:'Baue eine Armee nach deinen Regeln.',piece:'r',color:'w',feature:'Zwei Damen? Oder lieber mehr Springer?',detail:'Beide stellen vor der Partie ihre eigene Grundreihe zusammen. Sieben Offiziere, 31 Punkte und ein König — eure Wahl entscheidet die Strategie.'},fog:{tag:'Verborgene Felder',summary:'Spiele mit verdeckten gegnerischen Figuren.',piece:'b',color:'b',feature:'Was plant dein Gegenüber im Verborgenen?',detail:'Du siehst nur deinen Teil des Bretts. Mit einer einmaligen Aufklärung kannst du ein Gebiet aufdecken. Online erhält jede Seite ihre eigene verdeckte Ansicht.'}};
function renderLobby(){
  $('#lobby-selected-name').textContent=MODES[lobbyMode].name;$('#launcher-mode-image').src=`thumbnails/${lobbyMode}.svg`;
  $('#mode-cards').innerHTML=Object.entries(lobbyMeta).map(([id,m])=>`<button class="mode-card ${id===lobbyMode?'chosen':''}" data-lobby-mode="${id}" aria-pressed="${id===lobbyMode}"><div class="mode-thumbnail" aria-hidden="true"><img src="thumbnails/${id}.svg" alt="" decoding="async"><span class="catalog-player-count">1v1</span></div><span class="catalog-card-copy"><strong>${MODES[id].name}</strong><p>${m.summary}</p><span class="catalog-card-action">Partie vorbereiten</span></span><span class="selection-tick" aria-hidden="true">${id===lobbyMode?'✓':''}</span></button>`).join('');
  const m=lobbyMeta[lobbyMode];$('#lobby-mode-detail').innerHTML=`<div class="catalog-selection-copy"><p>${m.detail}</p></div><button class="subtle-button" id="lobby-detail-play">${lobbyMode==='draft'?'Armee entwerfen':MODES[lobbyMode].name+' spielen'}</button>`;
  for(const button of document.querySelectorAll('[data-lobby-mode]'))button.onclick=()=>{lobbyMode=button.dataset.lobbyMode;if(playLocation==='online'&&!ONLINE_MODES.includes(lobbyMode))playLocation='local';renderLobby();setup(lobbyMode)};$('#lobby-detail-play').onclick=()=>setup(lobbyMode);
  for(const button of document.querySelectorAll('[data-time]'))button.setAttribute('aria-pressed',+button.dataset.time===lobbyDuration?'true':'false');
  updateHomeScreen(lobbyMode);renderPlayLocation();
}
$('#lobby-play').onclick=()=>setup(lobbyMode);$('#home-rules').onclick=()=>showRules(lobbyMode);$('#back-home').onclick=showHome;$('#nav-home').onclick=showHome;$('#resume-game').onclick=()=>{if(roomLobby?.active){roomLobby.show();return}if(extraGames?.active){extraGames.show();return}if(multiplayer?.active){multiplayer.show();return}showGame();render()};
function showModeMenu(){if(inGame||(roomLobby?.active&&!roomLobby.view.hidden)||(multiplayer?.active&&!multiplayer.view.hidden)||(extraGames?.active&&!extraGames.view.hidden))showHome();$('#lobby-modes').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'})}
$('#nav-modes').onclick=showModeMenu;$('#choose-mode').onclick=showModeMenu;
$('.wordmark').onclick=e=>{e.preventDefault();showHome()};for(const button of document.querySelectorAll('[data-time]'))button.onclick=()=>{lobbyDuration=+button.dataset.time;renderLobby()};
setInterval(()=>{const now=performance.now(),elapsed=(now-tick)/1000;tick=now;if(onlineRoom&&onlineState){clocks=onlineRoom.clocks();renderClocks();return}if(!inGame||!started||ended||covered||modal.open)return;const side=chess.turn();clocks[side]=Math.max(0,clocks[side]-elapsed);renderClocks();if(clocks[side]<=0){ended=chess.isInsufficientMaterial()?'Remis nach Zeitablauf.':`${players[side==='w'?'b':'w']} gewinnt auf Zeit.`;selected=null;swapping=false;targetPower=null;render()}},100);
function cancelDrag(){
  if(drag){drag.ghost?.remove();const image=$(`[data-square="${drag.from}"] .piece`);if(image)image.style.visibility='';try{if($('#board').hasPointerCapture(drag.pointerId))$('#board').releasePointerCapture(drag.pointerId)}catch{}drag=null}
  $('#board').classList.remove('is-dragging');motion.dragOrigin=null;
}
$('#board').addEventListener('pointerdown',event=>{
  if(event.button!==0||motion.busy||covered||ended||swapping||targetPower||(onlineRoom&&!canOnlinePlay()&&!onlineRoom.canQueue))return;
  const square=event.target.closest('[data-square]'),from=square?.dataset.square,piece=from?chess.get(from):null;
  if(!piece||piece.color!==(onlineState?.you||chess.turn()))return;
  drag={from,pointerId:event.pointerId,x:event.clientX,y:event.clientY,active:false,ghost:null};
});
$('#board').addEventListener('pointermove',event=>{
  if(!drag||event.pointerId!==drag.pointerId)return;
  if(!drag.active&&Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<6)return;
  event.preventDefault();
  if(!drag.active){
    drag.active=true;selected=drag.from;started=true;tick=performance.now();renderBoard();
    const piece=$(`[data-square="${drag.from}"] .piece`),rect=piece.getBoundingClientRect();
    drag.width=rect.width;drag.height=rect.height;drag.ghost=piece.cloneNode();drag.ghost.className='drag-piece';drag.ghost.setAttribute('aria-hidden','true');Object.assign(drag.ghost.style,{width:rect.width+'px',height:rect.height+'px'});document.body.append(drag.ghost);piece.style.visibility='hidden';$('#board').classList.add('is-dragging');
    try{$('#board').setPointerCapture(event.pointerId)}catch{}
  }
  drag.ghost.style.left=event.clientX-drag.width/2+'px';drag.ghost.style.top=event.clientY-drag.height/2+'px';
},{passive:false});
$('#board').addEventListener('pointerup',event=>{
  if(!drag||event.pointerId!==drag.pointerId)return;
  if(!drag.active){drag=null;return}
  suppressDragClick=performance.now();const destination=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-square]')?.dataset.square;
  const rect=drag.ghost.getBoundingClientRect();cancelDrag();
  if(destination){motion.dragOrigin={x:rect.left,y:rect.top};const count=plies;chooseSquare(destination);if(count===plies&&!onlineRoom?.busy)motion.dragOrigin=null}else{selected=null;renderBoard()}
});
$('#board').addEventListener('contextmenu',event=>{event.preventDefault();selected=null;onlineRoom?.cancelPremove();renderBoard()});
$('#board').addEventListener('pointercancel',()=>{cancelDrag();selected=null;renderBoard()});
function canOnlinePlay(){return !!onlineRoom&&onlineRoom.connected&&!onlineRoom.busy&&onlineState?.phase==='playing'&&onlineState.turn===onlineState.you}
function resetPlayerRows(blackBottom=false){
  const card=$('.board-card'),wrap=$('.board-wrap'),toolbar=$('.board-toolbar'),white=$('#white-player'),black=$('#black-player');
  card.insertBefore(blackBottom?white:black,wrap);card.insertBefore(blackBottom?black:white,toolbar);
  white.classList.toggle('bottom-player',!blackBottom);black.classList.toggle('bottom-player',blackBottom);
}
function detachOnline(){if(onlineRoom)onlineRoom.stop();onlineRoom=null;onlineState=null;onlineRevision=-1;onlineEventId=null;document.body.classList.remove('in-online','online-blocked');$('#online-panel').hidden=true;resetPlayerRows();$('#game-view .game-topline>span').textContent='Lokale Partie · 1 gegen 1';$('#black-player .player-meta>span').textContent='Die dunkle Seite';$('#white-player .player-meta>span').textContent='Der erste Zug gehört dir';if(new URL(location.href).searchParams.has('room'))history.replaceState(null,'',location.pathname)}
function setup(chosen=inGame?mode:lobbyMode){if(playLocation==='online')return setupOnline(chosen);detachOnline();return setupLocal(chosen)}
function renderPlayLocation(){
  for(const button of document.querySelectorAll('[data-location]'))button.setAttribute('aria-pressed',String(button.dataset.location===playLocation));
  const available=ONLINE_MODES.includes(lobbyMode),online=playLocation==='online';
  $('#lobby-play').textContent=online?'Raum erstellen':'Partie vorbereiten';$('#lobby-play').disabled=online&&!available;
  $('#launcher-location-note').textContent=online?'Privater Einladungslink ohne Anmeldung':'Zu zweit am selben Gerät';
  $('#online-availability').textContent=online&&!available?'Alle neun Spielmodi sind online verfügbar.':'';
  $('#join-code-form').hidden=!online;$('#online-resume').hidden=!lastSeat();
  const detail=$('#lobby-detail-play');if(detail){detail.textContent=online&&!available?'Lokal ausprobieren':lobbyMode==='draft'?'Armee entwerfen':MODES[lobbyMode].name+' spielen';detail.onclick=()=>online&&!available?(playLocation='local',renderLobby(),setupLocal(lobbyMode)):setup(lobbyMode)}
}
function roomLink(room){const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('room',room);return url.href}
async function copyRoomLink(){if(!onlineState)return;const link=roomLink(onlineState.room);try{await navigator.clipboard.writeText(link);notify('Einladungslink kopiert. Schick ihn deinem Freund.')}catch{openModal(`<p class="eyebrow">DEIN EINLADUNGSLINK</p><h2>Gemeinsam ans Brett.</h2><p>Kopiere diesen Link und schicke ihn deinem Freund.</p><div class="share-link">${escapeText(link)}</div>`)} }
function renderOnlinePanel(){
  const panel=$('#online-panel');if(!onlineRoom||!onlineState){panel.hidden=true;return}
  panel.hidden=false;const s=onlineState,other=s.you==='w'?'b':'w',waiting=s.phase==='waiting',drafting=preparingDraft();
  panel.className='online-panel'+(!onlineRoom.connected?' offline':'')+(waiting?' waiting':'');
  const connection=!onlineRoom.connected?'Verbindung unterbrochen. Wir verbinden dich erneut.':onlineRoom.busy?'Dein Zug wird bestätigt …':waiting?'Raum geöffnet. Dein Gegenüber kann beitreten.':s.bots?.[other]?(s.phase==='playing'&&s.turn===other?'Der Bot denkt nach.':'Dein Bot ist bereit.'):s.presence[other]?'Beide Spieler sind verbunden.':'Dein Gegenüber ist gerade nicht verbunden. Die Uhr läuft weiter.';
  const renderKey=JSON.stringify([s.room,s.phase,s.you,s.players[other],connection,s.draft?.ready]);
  if(panel.dataset.renderKey!==renderKey){panel.dataset.renderKey=renderKey;
  panel.innerHTML=`<div><div class="room-title-row"><strong>${drafting?(s.draft.own?'Deine Armee ist bereit':'Wähle deine Armee'):waiting?'Warte auf deinen Freund':s.phase==='finished'?'Partie beendet':'Gemeinsam am Brett'}</strong><span class="room-code">${s.room}</span></div><p>${drafting?'Die Uhr startet, sobald beide Armeen bestätigt sind.':waiting?'Die Partie beginnt, sobald dein Freund über den Link beitritt.':`Du spielst ${s.you==='w'?'Weiß':'Schwarz'} · ${escapeText(s.players[other]||'Dein Gegenüber')}`}</p><div class="connection-line" role="status">${connection}</div></div><div class="room-buttons"><button class="subtle-button" id="copy-room">Link kopieren</button>${s.phase==='playing'?'<button class="resign-button" id="online-resign">Aufgeben</button>':''}</div>`;
  $('#copy-room').onclick=copyRoomLink;if($('#online-resign'))$('#online-resign').onclick=()=>{openModal('<p class="eyebrow">PARTIE AUFGEBEN</p><h2>Wirklich aufgeben?</h2><p>Dein Gegenüber gewinnt diese Partie.</p><button class="primary" id="confirm-resign">Partie aufgeben</button><button class="text-button" id="keep-playing">Weiterspielen</button>');$('#confirm-resign').onclick=()=>{closeModal();onlineRoom.command({type:'resign'})};$('#keep-playing').onclick=closeModal};
  }
  document.body.classList.toggle('online-blocked',!canOnlinePlay());
  if(drafting)$('#status').textContent=s.draft.own?'Warte auf die andere Armee.':'Stelle deine Armee zusammen.';else if(waiting)$('#status').textContent='Warte auf dein Gegenüber.';else if(!onlineRoom.connected)$('#status').textContent='Verbindung wird wiederhergestellt …';else if(onlineRoom.busy)$('#status').textContent='Zug wird gesendet …';else if(!s.ended&&!swapping&&!targetPower)$('#status').textContent=s.turn===s.you?(chess.isCheck()?'Du stehst im Schach.':'Du bist am Zug.'):`${players[s.turn]} ist am Zug.`;
  $('#undo').disabled=true;
}
function applyOnlineState(s){
  if(s.lobby||s.roomVote||s.multi||s.extra){activateOnline(onlineRoom.seat,s);return}
  const isNew=onlineRevision<0||(s.round||1)!==(onlineState?.round||1),changed=s.revision!==onlineRevision,before=changed?motion.snapshot():null,oldEnded=onlineState?.ended,planning=onlineRoom?.canQueue?selected:null;
  onlineState=s;clocks=onlineRoom.clocks();
  if(!changed){renderClocks();renderOnlinePanel();return}
  onlineRevision=s.revision;mode=s.mode;lobbyMode=s.mode;duration=s.duration;players={w:s.players.w,b:s.players.b||'Dein Freund'};chess=s.fog?new FogBoard(s):new Chess(s.fen||undefined);abilities=s.abilities||freshAbilities();captured=s.captured||{w:[],b:[]};portalIndex=s.portalIndex||0;actions=s.actions;plies=s.plies;ended=s.ended;started=s.phase==='playing';covered=false;snapshots=[];selected=null;swapFirst=null;swapping=false;targetPower=null;recallType=null;revealed=s.fog?.revealed||[];scouts={w:true,b:true};if(s.fog)scouts[s.you]=s.fog.scoutAvailable;if(isNew)onlineDraftArmy=[];if(s.draft?.own)onlineDraftArmy=[...s.draft.own];
  chaosText=s.portalIndex?'Die Portale sind gewandert. Plane deinen nächsten Sprung.':'Die Portale sind geöffnet.';
  if(isNew){duelResults.reset();flipped=s.you==='b';hasGame=true;showGame();resetPlayerRows(s.you==='b')}else if(planning&&chess.get(planning)?.color===s.you)selected=planning;
  document.body.classList.add('in-online');$('#black-player .player-meta>span').textContent=s.you==='b'?'Du spielst Schwarz':'Dein Gegenüber';$('#white-player .player-meta>span').textContent=s.you==='w'?'Du spielst Weiß':'Dein Gegenüber';$('#game-view .game-topline>span').textContent=`Online · Raum ${s.room}`;
  render();
  const event=s.lastEvent||(s.fog&&!isNew?visibleOwnMove(before,s.fog.pieces,s.you,'fog-'+(s.round||1)+'-'+s.plies):null);if(!isNew&&event&&event.id!==onlineEventId&&inGame){motion.cancel();if(event.type==='move')motion.slide(before,event.from,event.exit||event.to,{capture:event.capture,portalEntry:event.portalEntry});else if(event.type==='teleport')motion.teleport(before,event.from,event.to);else if(event.type==='swap')motion.swap(before,event.from,event.to);else if(event.type==='recall')motion.recall(event.to);else if(event.type==='advance'){motion.slide(before,event.from,event.to);motion.announce('Vorstoß',`${event.from} → ${event.to}`,'teleport')}else if(event.type==='scan')motion.scan(event.to);if(event.portalShift){const generation=motion.generation;setTimeout(()=>{if(onlineRoom&&generation===motion.generation)motion.shift()},900)}}
  onlineEventId=event?.id||null;if(isNew)motion.start();

}
function activateOnline(seat,state){
  if(state.lobby||state.roomVote){roomLobby.activate(seat,state);return}roomLobby?.stop();
  if(state.extra){extraGames.activate(seat,state);return}extraGames?.stop();if(state.multi){multiplayer.activate(seat,state);return}multiplayer?.stop();
  if(onlineRoom)onlineRoom.stop();onlineState=null;onlineRevision=-1;onlineEventId=null;playLocation='online';
  onlineRoom=new OnlineRoom(seat,{onState:applyOnlineState,onConnection:()=>{if(onlineState){renderOnlinePanel();renderMatchTools();if(inGame)renderSide()}},onPremoveChange:()=>{renderBoard();renderMatchTools()},onError:message=>notify(message)});
  const url=new URL(location.href);url.searchParams.set('room',seat.room);history.replaceState(null,'',url);onlineRoom.start(state);
}
function setupOnline(chosen=lobbyMode){
  if(!ONLINE_MODES.includes(chosen)){notify('Dieser Modus ist momentan am selben Gerät spielbar.');return}
  const seat=lastSeat();openModal(`<p class="eyebrow">DEIN ONLINE-SPIELRAUM</p><h2>Lade deinen Freund ein.</h2><p>Erstelle eure Lobby und teile den Link. Modus und Bedenkzeit könnt ihr dort gemeinsam ändern.</p><form id="create-room-form"><label><span class="field-label">Dein Name</span><input class="field" name="name" maxlength="20" autocomplete="nickname" value="${escapeText(seat?.name||'')}" placeholder="Wie heißt du?" required></label><label class="field-label" for="online-mode">Euer Modus</label><select class="field" id="online-mode" name="mode">${ONLINE_MODES.map(id=>`<option value="${id}" ${id===chosen?'selected':''}>${MODES[id].name}</option>`).join('')}</select><label class="field-label" for="online-time">Bedenkzeit pro Person</label><select class="field" id="online-time" name="duration">${[180,300,600,900].map(t=>`<option value="${t}" ${t===lobbyDuration?'selected':''}>${t/60} Minuten</option>`).join('')}</select><button class="primary" type="submit">Raum erstellen</button><p class="room-error" id="room-error" role="alert" hidden></p></form><p class="online-help">Ohne Konto. Der Raum bleibt 24 Stunden verfügbar. Zum Wiederbeitritt verwendest du denselben Browser. Online laufen die Uhren auch bei Unterbrechungen weiter.</p>`);
  $('#create-room-form').onsubmit=async event=>{event.preventDefault();const button=event.target.querySelector('button'),data=new FormData(event.target);button.disabled=true;button.textContent='Raum wird erstellt …';try{const result=await createRoom({name:data.get('name'),mode:data.get('mode'),duration:+data.get('duration')});closeModal();activateOnline(result.seat,result.state)}catch(error){$('#room-error').textContent=error.message;$('#room-error').hidden=false;button.disabled=false;button.textContent='Erneut versuchen'}};
}
async function openInvitation(rawCode){
  const code=String(rawCode||'').trim().toUpperCase();if(!/^[A-HJ-NP-Z2-9]{10}$/.test(code)){notify('Gib einen gültigen Raumcode mit zehn Zeichen ein.');return}
  const seat=savedSeat(code);if(seat){openModal('<p class="eyebrow">DEIN SPIELRAUM</p><h2>Wir holen dein Brett zurück …</h2>');try{if(seat.pending){const result=await joinRoom(code,seat.name,seat.requestedSeat);closeModal();activateOnline(result.seat,result.state)}else{const {data}=await roomRequest(`/rooms/${code}`,{token:seat.token});closeModal();activateOnline(seat,data)}}catch(error){openModal(`<p class="eyebrow">RAUM NICHT ERREICHBAR</p><h2>Noch ein Versuch?</h2><p>${escapeText(error.message)}</p><button class="primary" id="retry-room">Erneut verbinden</button>`);$('#retry-room').onclick=()=>openInvitation(code)}return}
  openModal('<p class="eyebrow">EINE EINLADUNG FÜR DICH</p><h2>Raum wird geladen …</h2>');
  try{const {data}=await roomRequest(`/rooms/${code}`);if(data.extra||isExtra(data.mode)){if(!data.full&&data.phase==='waiting'){extraGames.joinInvitation(data);return}}if(data.multi||isMulti(data.mode)){if(!data.full&&data.phase==='waiting'){multiplayer.joinInvitation(data);return}}if(data.full||data.phase!=='waiting'){openModal('<p class="eyebrow">DIESER RAUM IST VOLL</p><h2>Die Plätze sind vergeben.</h2><p>Wenn du schon mitspielst, öffne den Link in deinem ursprünglichen Browser. Sonst bitte deinen Freund um einen neuen Raum.</p>');return}
    openModal(`<p class="eyebrow">EINE EINLADUNG FÜR DICH</p><h2>${escapeText(data.host)} wartet auf dich.</h2><div class="invitation-box"><strong>${MODES[data.mode].name}</strong><span>${data.duration/60} Minuten · Du spielst Schwarz</span></div><form id="join-room-form"><label><span class="field-label">Dein Name</span><input class="field" name="name" maxlength="20" placeholder="Wie heißt du?" autocomplete="nickname" required></label><button class="primary" type="submit">Beitreten und losspielen</button><p class="room-error" id="room-error" hidden role="alert"></p></form><p class="online-help">${data.mode==='draft'?'Nach dem Beitritt stellt ihr eure Armeen getrennt zusammen. Die Uhr startet nach beiden Bestätigungen.':'In der Lobby stimmt ihr über den Modus ab. Die Partie beginnt, wenn alle bereit sind.'}</p>`);
    $('#join-room-form').onsubmit=async event=>{event.preventDefault();const button=event.target.querySelector('button');button.disabled=true;button.textContent='Du trittst bei …';try{const result=await joinRoom(code,new FormData(event.target).get('name'));closeModal();activateOnline(result.seat,result.state)}catch(error){$('#room-error').textContent=error.message;$('#room-error').hidden=false;button.disabled=false;button.textContent='Erneut versuchen'}};
  }catch(error){openModal(`<p class="eyebrow">RAUM NICHT ERREICHBAR</p><h2>Das hat noch nicht geklappt.</h2><p>${escapeText(error.message)}</p><button class="primary" id="retry-room">Erneut versuchen</button>`);$('#retry-room').onclick=()=>openInvitation(code)}
}
function resumeInvitation(){const room=new URL(location.href).searchParams.get('room');if(room)openInvitation(room)}
for(const button of document.querySelectorAll('[data-location]'))button.onclick=()=>{playLocation=button.dataset.location;renderLobby();renderPlayLocation()};
$('#join-code-form').onsubmit=event=>{event.preventDefault();openInvitation(new FormData(event.target).get('room'))};
$('#online-resume').onclick=()=>{const seat=lastSeat();if(seat)openInvitation(seat.room)};
roomLobby=new RoomLobby({openModal,closeModal,notify,onHome:showHome,onRoomState:activateOnline,onBeforeActivate:()=>{extraGames?.stop();multiplayer?.stop();duelResults.reset();detachOnline();cancelDrag();motion.cancel();hasGame=false},onEnter:()=>{inGame=false;$('#home-view').hidden=true;$('#game-view').hidden=true;document.body.classList.remove('in-menu');$('#nav-home').removeAttribute('aria-current')}});
multiplayer=new Multiplayer({openModal,closeModal,notify,onExplosion:()=>motion.sound('atomic'),onHome:showHome,onRoomState:activateOnline,onLobby:(seat,state)=>roomLobby.activate(seat,state),onBeforeActivate:()=>{extraGames?.stop();duelResults.reset();detachOnline();cancelDrag();motion.cancel();hasGame=false},onEnter:()=>{inGame=false;$('#home-view').hidden=true;$('#game-view').hidden=true;document.body.classList.remove('in-menu');$('#nav-home').removeAttribute('aria-current')}});
extraGames=new ExtraGames({openModal,closeModal,notify,onHome:showHome,onExplosion:()=>motion.sound('atomic'),onRoomState:activateOnline,onLobby:(seat,state)=>roomLobby.activate(seat,state),onBeforeActivate:()=>{multiplayer?.stop();duelResults.reset();detachOnline();cancelDrag();motion.cancel();hasGame=false},onEnter:()=>{inGame=false;$('#home-view').hidden=true;$('#game-view').hidden=true;document.body.classList.remove('in-menu');$('#nav-home').removeAttribute('aria-current')}});
initHomeScreen(selectedMode=>{lobbyMode=selectedMode;renderLobby()});
render();showHome();renderPlayLocation();resumeInvitation();
