export function directionalCell(cells,current,key){
  const axis=key==='ArrowLeft'||key==='ArrowRight'?'x':'y',sign=key==='ArrowLeft'||key==='ArrowUp'?-1:1,other=axis==='x'?'y':'x';
  return cells.filter(c=>c.id!==current.id&&(c[axis]-current[axis])*sign>2).sort((a,b)=>{const score=c=>Math.abs(c[axis]-current[axis])+Math.abs(c[other]-current[other])*3;return score(a)-score(b)})[0]?.id;
}
const identity=p=>p?`${p.owner||p.color}:${p.type}:${p.id||''}`:null;

/** One pointer path for rectangular buttons, SVG cells and touch screens. */
export class BoardInput{
  constructor(board,options){
    this.board=board;this.o=options;this.drag=null;this.suppressUntil=0;this.abort=new AbortController();const signal=this.abort.signal;
    board.addEventListener('pointerdown',e=>this.down(e),{signal});
    board.addEventListener('lostpointercapture',()=>{if(this.drag&&!this.drag.waiting)this.cancel()},{signal});
    window.addEventListener('pointermove',e=>this.move(e),{signal,passive:false});
    window.addEventListener('pointerup',e=>this.up(e),{signal});
    board.addEventListener('click',e=>{if(performance.now()<this.suppressUntil){e.preventDefault();e.stopImmediatePropagation();return}const at=this.square(e.target);if(at&&this.o.pings?.intent(e)){e.preventDefault();e.stopImmediatePropagation();this.o.pings.pick(at,at,false,e)}else if(at&&e.detail===0)requestAnimationFrame(()=>this.cell(at)?.focus({preventScroll:true}))},{signal,capture:true});
    board.addEventListener('dragstart',e=>e.preventDefault(),{signal});
    board.addEventListener('keydown',e=>this.key(e),{signal});
    for(const name of ['pointercancel','blur','resize'])window.addEventListener(name,()=>this.cancel(),{signal});
    window.addEventListener('scroll',()=>this.cancel(),{signal,capture:true,passive:true});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.cancel()},{signal});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'){this.cancel();this.o.pings?.cancel()}},{signal});
  }
  cell(at){return [...this.board.querySelectorAll(this.o.cell)].find(c=>c.getAttribute(this.o.attribute)===at)}
  square(node){const cell=node?.closest?.(this.o.cell);return cell&&this.board.contains(cell)?cell.getAttribute(this.o.attribute):null}
  hit(x,y){for(const node of document.elementsFromPoint(x,y)){const at=this.square(node);if(at)return at}return null}
  enabled(){return this.o.enabled()&&!document.querySelector('dialog[open]')}
  down(e){
    if(e.button!==0||!e.isPrimary||!this.enabled())return;
    this.cancel();const from=this.square(e.target),ping=from&&this.o.pings?.intent(e);if(!from||(!ping&&!this.o.canDrag?.(from)))return;
    this.drag={from,id:e.pointerId,x:e.clientX,y:e.clientY,touch:e.pointerType==='touch',ping,identity:identity(this.o.piece?.(from)),context:this.o.context?.(),active:false};
    // Controlled pieces own the touch gesture; empty board space remains scrollable.
  }
  move(e){
    const d=this.drag;if(!d||d.id!==e.pointerId||d.waiting)return;
    if(!this.enabled()||d.context!==this.o.context?.()){this.cancel();return}
    if(!d.active&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<(d.touch?10:6))return;
    e.preventDefault();
    if(!d.active){
      d.active=true;
      if(!d.ping){
        this.o.select(d.from);const image=this.cell(d.from)?.querySelector(this.o.image||'img,image');if(!image){this.cancel();return}
        const r=image.getBoundingClientRect();d.width=r.width;d.height=r.height;
        d.ghost=document.createElement('div');d.ghost.className='board-drag-ghost';d.ghost.setAttribute('aria-hidden','true');
        const img=document.createElement('img');img.src=image.getAttribute('src')||image.getAttribute('href');img.alt='';d.ghost.append(img);d.label=document.createElement('span');d.ghost.append(d.label);Object.assign(d.ghost.style,{width:r.width+'px',height:r.height+'px'});(this.board.closest('dialog')||document.body).append(d.ghost);
      }
      this.board.classList.add('input-dragging');
      try{this.board.setPointerCapture(e.pointerId)}catch{}
    }
    const to=this.hit(e.clientX,e.clientY);d.to=to;
    if(d.ping){this.o.pings.preview(d.from,to);return}
    const valid=to&&this.o.targets(d.from).includes(to);d.valid=valid;
    this.clearTarget();if(valid)this.cell(to)?.classList.add('input-target');
    d.label.textContent=to?(this.o.label?.(to)||to):'Abbrechen';d.ghost.classList.toggle('invalid',!valid);
    d.left=e.clientX-d.width/2;d.top=e.clientY-d.height/2-(d.touch?d.height*.75:0);
    Object.assign(d.ghost.style,{left:d.left+'px',top:d.top+'px'});this.hideSource();
  }
  up(e){
    const d=this.drag;if(!d||d.id!==e.pointerId||d.waiting)return;
    if(!d.active&&!d.ping){this.drag=null;return}
    this.suppressUntil=performance.now()+550;
    const to=this.hit(e.clientX,e.clientY);
    if(d.ping){this.cancel();if(this.enabled()&&to)this.o.pings.pick(d.from,to,d.active,e);return}
    if(!this.enabled()||!this.o.canDrag(d.from)||d.context!==this.o.context?.()||identity(this.o.piece(d.from))!==d.identity||!this.o.targets(d.from).includes(to)){this.cancel();return}
    const origin={x:d.left,y:d.top,from:d.from,to,at:performance.now()};
    d.waiting=true;this.clearTarget();this.board.classList.remove('input-dragging');
    let result;try{result=this.o.drop(d.from,to,origin)}catch(error){this.cancel();throw error}
    // Hold the piece until the server confirms; accepted moves start their settle animation here.
    Promise.resolve(result).finally(()=>{if(this.drag===d)this.cancel()});
  }
  hideSource(){const d=this.drag;if(d?.active&&!d.ping)this.cell(d.from)?.querySelector(this.o.image||'img,image')?.classList.add('input-source')}
  clearTarget(){for(const c of this.board.querySelectorAll('.input-target'))c.classList.remove('input-target')}
  sync(){
    for(const c of this.board.querySelectorAll(this.o.cell))c.classList.toggle('input-grabbable',this.enabled()&&!!this.o.canDrag?.(c.getAttribute(this.o.attribute)));
    const d=this.drag;if(d&&!d.waiting&&(d.context!==this.o.context?.()||!d.ping&&identity(this.o.piece(d.from))!==d.identity))this.cancel();else this.hideSource();
    this.o.pings?.draw();
  }
  cancel(){
    const d=this.drag;this.drag=null;d?.ghost?.remove();this.clearTarget();this.board.classList.remove('input-dragging');for(const image of this.board.querySelectorAll('.input-source'))image.classList.remove('input-source');
    if(d){try{if(this.board.hasPointerCapture(d.id))this.board.releasePointerCapture(d.id)}catch{}}
    this.o.pings?.preview(null,null);
  }
  key(e){
    if(!this.enabled())return;const at=this.square(e.target);if(!at)return;
    if(e.key.startsWith('Arrow')){
      const cells=[...this.board.querySelectorAll(this.o.cell)].filter(c=>!c.disabled).map(c=>{const r=c.getBoundingClientRect();return {id:c.getAttribute(this.o.attribute),x:r.left+r.width/2,y:r.top+r.height/2}}),current=cells.find(c=>c.id===at),next=current&&directionalCell(cells,current,e.key);
      if(next){e.preventDefault();this.cell(next)?.focus()}
    }else if(['Enter',' '].includes(e.key)){
      if(this.o.pings?.intent(e)){e.preventDefault();e.stopImmediatePropagation();this.o.pings.pick(at,at,false,e)}
      else if(e.target.closest(this.o.cell)?.tagName.toLowerCase()!=='button')requestAnimationFrame(()=>this.cell(at)?.focus({preventScroll:true}));
    }
  }
  destroy(){this.cancel();this.abort.abort()}
}
