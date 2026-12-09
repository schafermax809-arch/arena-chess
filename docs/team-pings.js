import {pingTeam,validPingSquare,PING_TTL} from './ping-rules.js?v=input-1';
import {roomRequest} from './online.js?v=party-2';
const names={attack:'Angriff',defend:'Hilfe',move:'Zugvorschlag'};
const symbols={attack:'◎',defend:'◇',move:'↗'};
let serial=0;
export class TeamPings{
  constructor({anchor,state,room,boards,notify,label}){
    Object.assign(this,{getState:state,getRoom:room,getBoards:boards,notify,label});this.id='team-pings-'+(++serial);this.items=[];this.seen=new Set();this.mode=null;this.first=null;this.active=false;this.previewLine=null;this.pending=new Map();
    this.toolbar=document.createElement('div');this.toolbar.className='team-ping-tools';this.toolbar.hidden=true;this.toolbar.innerHTML=`<span class="team-ping-label">Team-Ping</span><div role="group" aria-label="Team-Ping auswählen">${Object.keys(names).map(k=>`<button type="button" data-ping="${k}" aria-label="${names[k]} markieren" aria-pressed="false"><span aria-hidden="true">${symbols[k]}</span>${names[k]}</button>`).join('')}</div><span class="team-ping-hint">Shift + Klick zum Markieren</span><span class="team-ping-announcement" role="status" aria-live="polite"></span>`;anchor.before(this.toolbar);
    this.toolbar.onclick=e=>{const kind=e.target.closest('[data-ping]')?.dataset.ping;if(kind){this.mode=this.mode===kind?null:kind;this.first=null;this.updateTools()}};
    this.layer=document.createElementNS('http://www.w3.org/2000/svg','svg');this.layer.classList.add('team-ping-layer');this.layer.setAttribute('aria-hidden','true');this.layer.innerHTML=`<defs><marker id="${this.id}-arrow" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="currentColor"/></marker></defs><g></g>`;document.body.append(this.layer);
    this.timer=setInterval(()=>{if(this.active)this.draw()},250);
    this.observer=new ResizeObserver(()=>this.draw());this.observer.observe(anchor);
    window.addEventListener('scroll',()=>this.draw(),{passive:true,capture:true});window.addEventListener('resize',()=>this.draw());
  }
  available(){const s=this.getState(),r=this.getRoom();return this.active&&r?.connected&&s?.phase==='playing'&&!s.lobby&&!s.roomVote&&s.multi?.alive?.[s.you]!==false&&pingTeam(s,s.you)!==null}
  update(s){
    const context=`${s.room}:${s.round||1}:${s.you}`;
    if(context!==this.context){this.items=[];this.seen.clear();this.pending.clear();this.cancel();this.context=context}
    this.active=true;const now=this.serverNow();
    this.items=[...(s.pings||[]),...this.pending.values()].filter((p,i,a)=>p.expiresAt>now&&a.findIndex(q=>q.id===p.id)===i);
    for(const p of this.items){if(!this.seen.has(p.id)){this.seen.add(p.id);this.toolbar.querySelector('[role=status]').textContent=`${s.players[p.seat]||'Team'}: ${names[p.kind]} ${this.label?.(p.to,p.board)||p.to}`}}
    if(this.seen.size>200)this.seen=new Set(this.items.map(p=>p.id));
    this.updateTools();this.draw();
  }
  serverNow(){const s=this.getState(),r=this.getRoom();return s?(s.serverNow||Date.now())+Math.max(0,performance.now()-(r?.receivedAt||performance.now())):Date.now()}
  updateTools(){
    const available=this.available();this.toolbar.hidden=!available;
    for(const b of this.toolbar.querySelectorAll('[data-ping]'))b.setAttribute('aria-pressed',String(b.dataset.ping===this.mode));
    this.toolbar.querySelector('.team-ping-hint').textContent=this.first?'Jetzt das Zielfeld wählen':this.mode==='move'?'Start und Ziel wählen oder einen Pfeil ziehen':this.mode?'Feld markieren · Esc zum Abbrechen':'Shift + Klick oder Ziehen';
    for(const b of this.getBoards())b.node?.classList.toggle('ping-input-active',available&&!!this.mode);
  }
  forBoard(board){return {intent:e=>this.intent(e),pick:(from,to,drag,e)=>this.pick(board(),from,to,drag,e),preview:(from,to)=>this.preview(board(),from,to),draw:()=>this.draw(),cancel:()=>this.cancel()}}
  intent(e){return this.available()&&(this.mode||e.shiftKey?'ping':null)}
  async pick(board,from,to,drag,e){
    if(!this.intent(e)||!board)return;
    const s=this.getState();let kind=this.mode||'attack';
    if(!validPingSquare(s,board,to)||s.multi?.fog&&!s.multi.visible.includes(to)){this.notify('Wähle ein sichtbares Feld.');return}
    if(drag&&from!==to)kind='move';
    if(kind==='move'&&!drag){if(!this.first||this.first.board!==board){this.first={board,from:to};this.updateTools();this.preview(board,to,to);return}from=this.first.from}
    if(kind==='move'&&from===to){this.first=null;this.updateTools();return}
    const r=this.getRoom(),context=this.context,body={id:crypto.randomUUID(),round:s.round||1,kind,board,from:kind==='move'?from:null,to};
    const p={...body,seat:s.you,createdAt:this.serverNow(),expiresAt:this.serverNow()+PING_TTL};this.pending.set(p.id,p);this.items.push(p);this.cancel();this.draw();
    try{const {data}=await roomRequest(`/rooms/${r.seat.room}/pings`,{method:'POST',token:r.seat.token,body});if(this.context===context){this.pending.delete(p.id);this.items=data.pings||[];this.draw()}}
    catch(error){if(this.context===context){this.pending.delete(p.id);this.items=this.items.filter(q=>q.id!==p.id);this.draw();this.notify(error.message)}}
  }
  preview(board,from,to){this.previewLine=from?{board,from,to:to||from,kind:'move',preview:true}:null;this.draw()}
  cancel(){this.mode=null;this.first=null;this.previewLine=null;this.updateTools();this.draw()}
  hide(){this.active=false;this.pending.clear();this.cancel();this.layer.querySelector('g').replaceChildren()}
  draw(){
    const group=this.layer.querySelector('g');if(!this.available()){group.replaceChildren();return}const staging=document.createElementNS(this.layer.namespaceURI,'g');
    this.layer.setAttribute('viewBox',`0 0 ${innerWidth} ${innerHeight}`);
    const now=this.serverNow(),boards=this.getBoards();
    for(const p of [...this.items.filter(p=>p.expiresAt>now),...(this.previewLine?[this.previewLine]:[])]){
      const b=boards.find(b=>b.id===p.board);if(!b?.node||!b.node.getClientRects().length)continue;
      const bounds=b.node.getBoundingClientRect();let left=Math.max(0,bounds.left),top=Math.max(0,bounds.top),right=Math.min(innerWidth,bounds.right),bottom=Math.min(innerHeight,bounds.bottom);
      for(let node=b.node.parentElement;node&&node!==document.body;node=node.parentElement){const css=getComputedStyle(node),r=node.getBoundingClientRect();if(/auto|scroll|hidden|clip/.test(css.overflowX)){left=Math.max(left,r.left);right=Math.min(right,r.right)}if(/auto|scroll|hidden|clip/.test(css.overflowY)){top=Math.max(top,r.top);bottom=Math.min(bottom,r.bottom)}}
      if(right<=left||bottom<=top)continue;
      const find=at=>[...b.node.querySelectorAll(b.cell)].find(c=>c.getAttribute(b.attribute)===at),target=find(p.to);if(!target)continue;
      const rect=target.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2,size=Math.max(9,Math.min(rect.width,rect.height)*.34);
      const g=document.createElementNS(this.layer.namespaceURI,'g');g.classList.add('team-ping',`ping-${p.kind}`);if(p.preview)g.classList.add('ping-preview');
      const clip=document.createElementNS(this.layer.namespaceURI,'clipPath'),clipId=this.id+'-'+(p.id||'preview');clip.id=clipId;const box=document.createElementNS(this.layer.namespaceURI,'rect');for(const[k,v]of Object.entries({x:left,y:top,width:right-left,height:bottom-top}))box.setAttribute(k,v);clip.append(box);staging.append(clip);g.setAttribute('clip-path',`url(#${clipId})`);
      if(p.kind==='move'){
        const start=find(p.from)?.getBoundingClientRect();if(!start)continue;
        const line=document.createElementNS(this.layer.namespaceURI,'path');line.setAttribute('d',`M${start.left+start.width/2} ${start.top+start.height/2}L${x} ${y}`);line.setAttribute('marker-end',`url(#${this.id}-arrow)`);g.append(line);
      }
      const ring=document.createElementNS(this.layer.namespaceURI,p.kind==='defend'?'rect':'circle');
      if(p.kind==='defend'){for(const [k,v]of Object.entries({x:x-size,y:y-size,width:size*2,height:size*2,rx:size*.3}))ring.setAttribute(k,v)}else{ring.setAttribute('cx',x);ring.setAttribute('cy',y);ring.setAttribute('r',size)}g.append(ring);
      const text=document.createElementNS(this.layer.namespaceURI,'text');text.setAttribute('x',x);text.setAttribute('y',y+size*.3);text.setAttribute('font-size',size);text.textContent=p.kind==='attack'?'!':p.kind==='defend'?'+':'';g.append(text);staging.append(g);
    }
    if(group.innerHTML!==staging.innerHTML)group.replaceChildren(...staging.childNodes);
  }
}
