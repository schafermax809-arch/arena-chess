import {PieceMotion} from './piece-motion.js';
import {isThreeBoard,THREE_LAYOUTS,THREE_RULES} from './three-rules.js';
import {threeBoardMarkup} from './three-view.js';
import {MatchResults} from './results.js';
import {MULTI_MODES,SEAT_NAMES,PIECE_NAMES,SEATS,seatIds,validCell,cell,label,multiMoves,friendly} from './multiplayer-rules.js?v=three-1';
import {hexCells,hexRotate,hexLabel,isHex} from './hex-rules.js';
import {armyColor,seatName} from './multiplayer-colors.js';
import {applyArenaSkin,arenaCamp,hexCamp} from './arena-skins.js';
import {OnlineRoom,createRoom,joinRoom,lastSeat} from './online.js?v=three-1';
import {materialState,materialHTML,multiPlan,renderRematch,renderPremove,markPremove} from './match-tools.js?v=three-1';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=value=>{const n=Math.max(0,Math.ceil(value));return `${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`};
const modeDescription=mode=>({teams:'Spielt zu viert in zwei Teams.',three:'Wählt aus zwei Brettformen mit drei gleichwertigen Startseiten.',four:'Spielt zu viert gegeneinander.',juggernaut:'Kämpft zu dritt gegen einen verstärkten Boss.'}[mode]);
const pieceHTML=(p,mode)=>`<img class="multi-piece" src="pieces/teams/${armyColor(mode,p.owner)}${p.type.toUpperCase()}.svg" alt="" draggable="false" aria-hidden="true">`;
export class Multiplayer{
  constructor({openModal,closeModal,notify,onHome,onEnter,onBeforeActivate,onRoomState,onLobby}){
    Object.assign(this,{openModal,closeModal,notify,onHome,onEnter,onBeforeActivate,onRoomState,onLobby});this.room=null;this.state=null;this.selected=null;this.rotation=0;this.revision=-1;
    this.view=document.querySelector('#multiplayer-view');this.menu=document.querySelector('#multiplayer-menu');
    this.menu.innerHTML=`<div class="multi-mode-grid">${Object.entries(MULTI_MODES).map(([id,m])=>`<button class="multi-mode-card multi-card-${id}" data-party-mode="${id}"><span class="mode-thumbnail" aria-hidden="true"><img src="thumbnails/${id}.svg" alt="" decoding="async"><span class="catalog-player-count">${m.count} Personen</span></span><span class="catalog-card-copy"><strong>${m.name}<span class="catalog-variant-label">${m.label}</span></strong><p>${modeDescription(id)}</p><span class="catalog-card-action">Raum vorbereiten</span></span></button>`).join('')}</div>`;
    for(const button of this.menu.querySelectorAll('[data-party-mode]'))button.onclick=()=>this.setup(button.dataset.partyMode);
    if(location.hash==='#multiplayer-menu')requestAnimationFrame(()=>this.menu.querySelector('button')?.scrollIntoView({block:'start'}));
    this.view.innerHTML=`<div class="game-topline"><button class="text-button" id="multi-home">Zum Startmenü</button><span id="multi-room-label"></span></div><section class="multi-heading"><div><p class="eyebrow" id="multi-eyebrow"></p><h1 id="multi-title"></h1></div><button class="subtle-button" id="multi-rules">Spielregeln</button></section><div id="multi-online" class="multi-online" role="status"></div><section class="multi-layout"><div class="multi-board-panel"><div class="multi-turn-track" id="multi-turn-track"></div><div class="multi-board-frame"><div class="multi-board" id="multi-board" role="group" aria-label="Mehrspieler-Schachbrett"></div></div><div class="multi-board-footer"><p id="multi-status" aria-live="polite"></p><button class="subtle-button" id="multi-rotate">Brett drehen</button></div></div><aside class="multi-sidebar"><div id="multi-boss"></div><div class="multi-roster" id="multi-roster"></div><div class="multi-history"><div class="section-label"><span>PARTIEVERLAUF</span><span id="multi-move-count"></span></div><div id="multi-log"></div></div><button class="primary" id="multi-copy">Einladungslink kopieren</button><button class="text-button" id="multi-resign">Aufgeben</button></aside></section>`;
    this.pieceFX=new PieceMotion(this.find('#multi-board'),{cell:'[data-multi-square]',attribute:'data-multi-square',image:'img,image'});
    this.results=new MatchResults({view:this.view,anchor:this.find('#multi-turn-track'),openModal,closeModal,onLobby:()=>this.onLobby(this.room.seat,this.state)});
    this.find('#multi-online').insertAdjacentHTML('beforebegin','<button class="subtle-button arena-lobby-button" id="multi-room-lobby" hidden>Raum-Lobby / Modus wechseln</button>');this.find('#multi-room-lobby').onclick=()=>this.onLobby(this.room.seat,this.state);
    this.find('#multi-home').onclick=onHome;this.find('#multi-rules').onclick=()=>this.rules(this.state.mode);this.find('#multi-rotate').onclick=()=>{this.pieceFX.cancel();this.rotation=(this.rotation+1)%(isHex(this.state)||isThreeBoard(this.state)?3:4);this.renderBoard()};this.find('#multi-copy').onclick=()=>this.copy();
    this.find('#multi-resign').onclick=()=>{this.openModal('<p class="eyebrow">DEINE ARMEE VERLÄSST DIE ARENA</p><h2>Wirklich aufgeben?</h2><p>Deine Armee scheidet aus. Die anderen spielen weiter, sofern der Sieg noch offen ist.</p><button class="primary" id="multi-confirm-resign">Aufgeben</button>');document.querySelector('#multi-confirm-resign').onclick=()=>{this.closeModal();this.room.command({type:'resign'})}};
    this.find('#multi-board').addEventListener('click',e=>{const square=e.target.closest('[data-multi-square]');if(square)this.choose(square.dataset.multiSquare)});
    this.find('.multi-sidebar').insertAdjacentHTML('beforeend','<div class="rematch-panel" id="multi-rematch" hidden></div>');this.find('.multi-board-footer').insertAdjacentHTML('beforebegin','<div class="premove-bar" id="multi-premove" role="status" hidden></div>');
    this.find('#multi-board').addEventListener('keydown',e=>{if(isThreeBoard(this.state)&&['Enter',' '].includes(e.key)){const square=e.target.closest('[data-multi-square]');if(square){e.preventDefault();this.choose(square.dataset.multiSquare)}}});
    this.find('.multi-board-frame').insertAdjacentHTML('beforebegin','<div class="three-board-controls" id="three-board-controls" hidden></div>');
    const cancel=()=>{this.selected=null;this.room?.cancelPremove();if(this.state)this.renderBoard()};this.find('#multi-board').oncontextmenu=e=>{e.preventDefault();cancel()};document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!this.view.hidden)cancel()});
    setInterval(()=>{if(this.active&&!this.view.hidden)this.renderClocks()},100);
  }
  find(selector){return this.view.querySelector(selector)}
  get active(){return !!this.room}
  get canPlay(){return this.room?.connected&&!this.room.busy&&this.state?.phase==='playing'&&this.state.turn===this.state.you&&this.state.multi.alive[this.state.you]}
  hide(){this.pieceFX.cancel();this.results.hide();this.room?.cancelPremove();this.selected=null;this.view.hidden=true;document.body.classList.remove('in-multiplayer')}
  show(){if(!this.active)return;this.onEnter();this.view.hidden=false;document.body.classList.add('in-multiplayer');this.render();window.scrollTo({top:0,behavior:'instant'})}
  stop(){this.results.reset();this.room?.stop();this.room=null;this.state=null;this.selected=null;this.hide()}
  rules(mode){let m=MULTI_MODES[mode];if(mode==='three'&&(!this.state||this.view.hidden||isThreeBoard(this.state)))m={...m,rules:THREE_RULES};else if(mode==='three'&&this.state?.mode==='three'&&!this.view.hidden&&!isHex(this.state))m={...m,rules:['Dieser Raum verwendet noch das alte Kreuzbrett. Neue Dreier-Räume bieten zwei Brettformen mit 96 viereckigen Feldern.','Die Figuren ziehen wie gewohnt. Keine Rochade und kein en passant. Bauern werden an der gegenüberliegenden Brettkante zur Dame.','Königsschlag: Der letzte verbleibende König gewinnt.']};this.openModal(`<p class="eyebrow">${m.name}</p><h2>${m.label}</h2><ul>${m.rules.map(rule=>`<li>${rule}</li>`).join('')}</ul><button class="primary" id="multi-understood">Alles klar</button>`);document.querySelector('#multi-understood').onclick=this.closeModal}
  setup(mode){
    const m=MULTI_MODES[mode];this.openModal(`<p class="eyebrow">${m.tag} · ${m.count} PERSONEN</p><h2>${m.label}</h2><p>${modeDescription(mode)}</p><form id="multi-create-form"><label><span class="field-label">Dein Name</span><input class="field" name="name" required maxlength="20" autocomplete="nickname" value="${esc(lastSeat()?.name||'')}" placeholder="Wie heißt du?"></label><label><span class="field-label">Bedenkzeit pro Person${mode==='juggernaut'?' · Boss ×3':''}</span><select class="field" name="duration">${[180,300,600,900].map(n=>`<option value="${n}" ${n===300?'selected':''}>${n/60} Minuten</option>`).join('')}</select></label><div class="multi-rule-preview">${mode==='teams'?'Dein Team: Rot. Die Partner sitzen gegenüber.':mode==='juggernaut'?'Du spielst den Boss. Drei Königstreffer, zwei verstärkte Damen.':'Jeder gegen jeden. Der letzte König gewinnt.'}<br>Königsschlag statt Schachmatt. Die Partie beginnt erst mit ${m.count} Personen.</div><button class="primary" type="submit">${mode==='juggernaut'?'Boss-Raum erstellen':'Raum erstellen'}</button><p class="room-error" id="multi-form-error" role="alert" hidden></p></form><button class="text-button" id="multi-setup-rules">Alle Variantenregeln lesen</button>`);
    document.querySelector('#multi-setup-rules').onclick=()=>{this.rules(mode);const b=document.querySelector('#multi-understood');b.textContent='Zur Raumvorbereitung';b.onclick=()=>this.setup(mode)};
    document.querySelector('#multi-create-form').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('button'),data=new FormData(e.target);button.disabled=true;try{const result=await createRoom({name:data.get('name'),mode,duration:+data.get('duration')});this.closeModal();this.activate(result.seat,result.state)}catch(error){document.querySelector('#multi-form-error').textContent=error.message;document.querySelector('#multi-form-error').hidden=false;button.disabled=false}};
  }
  joinInvitation(data){
    const m=MULTI_MODES[data.mode];this.openModal(`<p class="eyebrow">${m.name} · ${m.label}</p><h2>${esc(data.host)} lädt dich ein.</h2><p>${modeDescription(data.mode)}</p><form id="multi-join-form"><label><span class="field-label">Dein Name</span><input class="field" name="name" required maxlength="20" autocomplete="nickname" placeholder="Wie heißt du?"></label><label><span class="field-label">Dein Platz</span><select class="field" name="seat">${data.availableSeats.map(id=>`<option value="${id}">${seatName(data.mode,id)}${data.mode==='teams'?` · Team ${+id[1]%2===0?'Rot':'Blau'}`:data.mode==='juggernaut'?' · Herausforderer':''}</option>`).join('')}</select></label><p class="multi-rule-preview">${m.count-Object.values(data.players).filter(Boolean).length} freie Plätze. Die Uhren starten erst, wenn alle da sind. Königsschlag statt Schachmatt.</p><button class="primary" type="submit">Der Arena beitreten</button><p class="room-error" id="multi-form-error" role="alert" hidden></p></form><button class="text-button" id="multi-join-rules">Variantenregeln</button>`);
    document.querySelector('#multi-join-rules').onclick=()=>{this.rules(data.mode);document.querySelector('#multi-understood').onclick=()=>this.joinInvitation(data)};
    document.querySelector('#multi-join-form').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('button'),form=new FormData(e.target);button.disabled=true;try{const result=await joinRoom(data.room,form.get('name'),form.get('seat'));this.closeModal();this.activate(result.seat,result.state)}catch(error){document.querySelector('#multi-form-error').textContent=error.message;document.querySelector('#multi-form-error').hidden=false;button.disabled=false}};
  }
  activate(seat,state){
    if(state.lobby||state.roomVote){this.onRoomState(seat,state);return}
    this.onBeforeActivate();this.stop();this.rotation=isHex(state)||isThreeBoard(state)?(3-(+state.you[1]))%3:+state.you[1];this.displayLayout=state.multi?.layout||'hexagon';this.revision=-1;
    this.room=new OnlineRoom(seat,{onState:s=>this.accept(s),onConnection:()=>{if(this.state)this.renderConnection()},onPremoveChange:()=>{if(this.state){this.renderBoard();this.renderConnection()}},onError:message=>this.notify(message)});
    const url=new URL(location.href);url.searchParams.set('room',seat.room);history.replaceState(null,'',url);this.room.start(state);this.show();
  }
  accept(state){
    if(state.lobby||state.roomVote||!state.multi){this.onRoomState(this.room.seat,state);return}
    const changed=state.revision!==this.revision,newRound=(state.round||1)!==(this.state?.round||1),event=state.lastEvent;
    const moving=changed&&!newRound&&this.state?.phase==='playing'&&state.plies===this.state.plies+1&&event?.type==='move'&&event.id!==this.state.lastEvent?.id,before=moving?this.pieceFX.snapshot():null;
    this.state=state;if(changed){if(newRound){this.pieceFX.cancel();this.rotation=isHex(state)||isThreeBoard(state)?(3-(+state.you[1]))%3:+state.you[1];this.displayLayout=state.multi?.layout||'hexagon';this.selected=null}else if(!this.room.canQueue||state.multi.board[this.selected]?.owner!==state.you)this.selected=null;this.revision=state.revision;this.render();if(before&&!this.view.hidden)this.pieceFX.play(before,event)}else{this.renderClocks();this.renderConnection()}
  }
  async copy(){const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('room',this.state.room);try{await navigator.clipboard.writeText(url.href);this.notify('Einladungslink kopiert. Alle Mitspieler nutzen denselben Link.')}catch{this.openModal(`<h2>Dein Einladungslink</h2><div class="share-link">${esc(url.href)}</div>`)}}
  render(){
    if(!this.state)return;const s=this.state,m=MULTI_MODES[s.mode];
    this.view.dataset.variant=s.mode;this.view.dataset.geometry=isThreeBoard(s)?'three':isHex(s)?'hex':'cross';this.find('#multi-title').textContent=m.label;this.find('#multi-eyebrow').textContent=`${m.name} · ${m.tag}`;this.find('#multi-room-label').textContent=`Online · Raum ${s.room}`;
    const ids=seatIds(s.mode),material=materialState(s);this.find('#multi-roster').innerHTML=ids.map(id=>`<div data-result-seat="${id}" class="multi-player seat-${id} ${s.turn===id&&s.phase==='playing'?'active':''} ${!s.multi.alive[id]?'eliminated':''}"><span class="multi-avatar">${id==='p0'&&s.mode==='juggernaut'?'♛':seatName(s.mode,id)[0]}</span><div><strong>${esc(s.players[id]||'Platz frei')}${id===s.you?' <small>Du</small>':''}</strong><span>${seatName(s.mode,id)}${s.mode==='teams'?` · ${+id[1]%2===0?'Team Rot':'Team Blau'}`:s.mode==='juggernaut'?id==='p0'?' · Boss':' · Herausforderer':''}${!s.multi.alive[id]?' · Ausgeschieden':''}</span>${materialHTML(material,id)}</div><time data-multi-clock="${id}"></time></div>`).join('');
    this.find('#multi-turn-track').innerHTML=ids.map(id=>`<span class="seat-${id} ${id===s.turn&&s.phase==='playing'?'current':''} ${!s.multi.alive[id]?'out':''}">${seatName(s.mode,id)}</span>`).join('<i>·</i>');
    this.find('#multi-boss').innerHTML=s.mode==='juggernaut'?`<div class="multi-boss-health"><span class="eyebrow">JUGGERNAUT · KÖNIGSTREFFER</span><strong>${Array.from({length:3},(_,i)=>`<i class="${i<(s.multi.alive.p0?s.multi.hp:0)?'full':''}">◆</i>`).join('')}</strong><p>Boss-Zug zwischen jedem Herausforderer. Damen ziehen auch wie Springer.</p></div>`:'';
    this.find('#multi-log').innerHTML=s.actions.slice(-60).map(a=>`<p class="${a.special?'event':'seat-'+a.color}">${esc(a.special||`${seatName(s.mode,a.color)} · ${a.san}`)}</p>`).join('')||'<p class="empty-history">Noch keine Züge</p>';
    this.find('#multi-log').scrollTop=this.find('#multi-log').scrollHeight;this.find('#multi-move-count').textContent=`${s.plies} Züge`;
    this.find('#multi-resign').hidden=s.phase!=='playing'||!s.multi.alive[s.you];this.renderBoard();this.renderClocks();this.renderConnection();
  }
  renderConnection(){
    if(!this.state)return;const s=this.state,m=MULTI_MODES[s.mode],count=Object.values(s.players).filter(Boolean).length;
    this.find('#multi-online').textContent=!this.room.connected?'Verbindung unterbrochen. Wir verbinden dich erneut.':this.room.busy?'Dein Zug wird bestätigt …':s.phase==='waiting'?`${count} von ${m.count} Spielern da. Teile den Link mit deinen Mitspielern.`:s.phase==='finished'?s.ended:`Du spielst ${seatName(s.mode,s.you)}${s.mode==='juggernaut'&&s.you==='p0'?' als Juggernaut':''}. Verbunden.`;
    this.find('#multi-status').textContent=s.ended|| (s.phase==='waiting'?'Alle Armeen starten gemeinsam.':!s.multi.alive[s.you]?'Du bist ausgeschieden und schaust zu.':this.room.busy?'Zug wird gesendet …':s.turn===s.you?'Dein Zug. Wähle eine Figur.':`${s.players[s.turn]} (${seatName(s.mode,s.turn)}) ist am Zug.`);
    this.find('#multi-room-lobby').hidden=!['waiting','finished'].includes(s.phase);this.find('#multi-board').setAttribute('aria-busy',String(this.room.busy));
    this.results.update(s,this.room);renderRematch(this.find('#multi-rematch'),s,this.room);renderPremove(this.find('#multi-premove'),this.room,()=>{this.selected=null;this.room.cancelPremove()});
  }
  renderClocks(){const clocks=this.room?.clocks();if(!clocks)return;for(const el of this.view.querySelectorAll('[data-multi-clock]')){el.textContent=time(clocks[el.dataset.multiClock]);el.classList.toggle('low',clocks[el.dataset.multiClock]<30)}}
  renderBoard(){
    if(!this.state)return;this.find('#three-board-controls').hidden=!isThreeBoard(this.state);if(isThreeBoard(this.state)){this.renderThreeBoard();return}if(isHex(this.state)){this.renderHexBoard();return}const s=this.state;this.find('#multi-board').classList.remove('hex-board','three-board');const board=s.multi.board,moves=this.selected?(this.room.canQueue?multiPlan(s,this.selected):multiMoves(s,this.selected)):[],last=s.lastEvent;let html='';
    for(let row=0;row<14;row++)for(let col=0;col<14;col++){
      let x=col,y=row;for(let i=0;i<this.rotation;i++)[x,y]=[13-y,x];
      if(!validCell(s.mode,x,y)){html+='<span class="multi-void" aria-hidden="true"></span>';continue}
      const square=cell(x,y),piece=board[square],selected=square===this.selected,legal=moves.includes(square),recent=last?.type==='move'&&(last.from===square||last.to===square);
      html+=`<button class="multi-square ${(x+y)%2?'dark':''} ${piece?'seat-'+piece.owner:''} ${selected?'selected':''} ${legal?'legal':''} ${recent?'last':''} ${piece?.type==='k'?'king-square':''}${arenaCamp(s.mode,x,y)}" data-multi-square="${square}" aria-label="${label(square)}, ${piece?`${seatName(s.mode,piece.owner)} ${PIECE_NAMES[piece.type]}`:'leer'}${legal?', möglicher Zug':''}" aria-pressed="${selected}">${piece?pieceHTML(piece,s.mode):''}${piece&&(s.mode==='teams'||(s.mode==='juggernaut'&&piece.owner!=='p0'))?`<span class="multi-owner-marker" aria-hidden="true">${s.mode==='teams'?(+piece.owner[1]<2?1:2):piece.owner[1]}</span>`:''}<span class="multi-coordinate" aria-hidden="true">${label(square)}</span></button>`;
    }
    this.find('#multi-board').innerHTML=html;
    applyArenaSkin(this.find('#multi-board'),s.mode,{rotation:this.rotation,hp:s.multi.hp});
    markPremove(this.find('#multi-board'),this.room,'[data-multi-square]',el=>el.dataset.multiSquare);this.pieceFX.refresh();
  }
  renderThreeBoard(){
    const s=this.state,board=this.find('#multi-board'),moves=this.selected?(this.room.canQueue?multiPlan(s,this.selected):multiMoves(s,this.selected)):[];
    board.classList.remove('hex-board');board.classList.add('three-board');board.innerHTML=threeBoardMarkup(s,{layout:this.displayLayout,rotation:this.rotation,selected:this.selected,moves,queue:this.room.premove});
    const controls=this.find('#three-board-controls');controls.hidden=false;controls.innerHTML='<span>Brettform</span><div role="group" aria-label="Brettform auswählen">'+Object.entries(THREE_LAYOUTS).map(([id,name])=>'<button data-three-layout="'+id+'" aria-pressed="'+(this.displayLayout===id)+'">'+name+'</button>').join('')+'</div>';
    this.pieceFX.refresh();for(const button of controls.querySelectorAll('[data-three-layout]'))button.onclick=()=>{this.pieceFX.cancel();this.displayLayout=button.dataset.threeLayout;this.renderThreeBoard()};
  }
  renderHexBoard(){
    const s=this.state,moves=this.selected?(this.room.canQueue?multiPlan(s,this.selected):multiMoves(s,this.selected)):[],last=s.lastEvent,board=this.find('#multi-board');
    board.classList.remove('three-board');board.classList.add('hex-board');
    board.innerHTML='<div class="hex-canvas">'+hexCells().map(([q,r])=>{
      const square=q+','+r,piece=s.multi.board[square],[a,b]=hexRotate(q,r,this.rotation),x=50+Math.sqrt(3)*(a+b/2)*3.36,y=50+1.5*b*3.36,legal=moves.includes(square),selected=this.selected===square,recent=last?.type==='move'&&(last.from===square||last.to===square);
      return '<button class="hex-square '+['hex-light','hex-mid','hex-dark'][((q-r)%3+3)%3]+' '+(piece?'seat-'+piece.owner:'')+' '+(legal?'legal':'')+' '+(selected?'selected':'')+' '+(recent?'last':'')+' '+(piece?.type==='k'?'king-square':'')+hexCamp(q,r)+'" style="left:'+x+'%;top:'+y+'%" data-multi-square="'+square+'" aria-label="'+hexLabel(square)+', '+(piece?seatName(s.mode,piece.owner)+' '+PIECE_NAMES[piece.type]:'leer')+(legal?', möglicher Zug':'')+'" aria-pressed="'+selected+'">'+(piece?pieceHTML(piece,s.mode):'')+'<span class="hex-coordinate" aria-hidden="true">'+hexLabel(square)+'</span></button>';
    }).join('')+'</div>';
    applyArenaSkin(board,s.mode,{rotation:this.rotation});
    markPremove(board,this.room,'[data-multi-square]',el=>el.dataset.multiSquare);this.pieceFX.refresh();
  }
  choose(square){if(!this.canPlay&&!this.room?.canQueue)return;const piece=this.state.multi.board[square],planning=this.room.canQueue;if(this.selected&&(planning?multiPlan(this.state,this.selected):multiMoves(this.state,this.selected)).includes(square)){const from=this.selected;this.selected=null;const a={type:'move',from,to:square};if(planning)this.room.queuePremove(a);else this.room.command(a);this.renderBoard();return}this.selected=piece?.owner===this.state.you&&this.selected!==square?square:null;this.renderBoard()}
}
