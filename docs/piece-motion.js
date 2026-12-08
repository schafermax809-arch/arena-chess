const ease='cubic-bezier(.22,.74,.2,1)';
const kind=src=>src?.match(/([kqrbnp])\.svg(?:\?|$)/i)?.[1].toLowerCase();
const rectangle=node=>{const r=node.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height}};
/** Infer only the player's own visible move; hidden opponent moves remain undisclosed. */
export function visibleOwnMove(before,pieces,color,id){
  if(!before||!pieces)return null;
  const own=new Map([...before].filter(([,p])=>new RegExp('/'+color+'[KQRBNP]\\.svg$','i').test('/'+p.src)));
  const removed=[...own].filter(([at])=>pieces[at]?.color!==color),added=Object.entries(pieces).filter(([at,p])=>p.color===color&&!own.has(at));
  let from,to;if(removed.length===1&&added.length===1){from=removed[0][0];to=added[0][0]}
  else if(removed.length===2&&added.length===2){from=removed.find(([,p])=>p.type==='k')?.[0];to=added.find(([,p])=>p.type==='k')?.[0]}
  if(!from||!to)return null;return {id,type:'move',from,to,capture:before.has(to)&&!own.has(to)};
}
export function travelFrames(dx,dy,{knight=false,height=48,dragged=false}={}){
  const lift=dragged?0:knight?Math.min(38,height*.65):Math.min(7,height*.11);
  return [{transform:'translate(0,0) scale(1)',filter:'drop-shadow(0 2px 1px #25352c35)'},
    {transform:`translate(${dx*.33}px,${dy*.33-lift}px) scale(${knight?1.12:1.035}) rotate(${knight?-4:0}deg)`,filter:`drop-shadow(0 ${knight?12:5}px ${knight?5:2}px #25352c30)`,offset:.4},
    {transform:`translate(${dx*.86}px,${dy*.86-lift*.35}px) scale(1.02)`,filter:'drop-shadow(0 4px 2px #25352c30)',offset:.8},
    {transform:`translate(${dx}px,${dy}px) scale(1)`,filter:'drop-shadow(0 2px 1px #25352c35)'}];
}

/** HTML and SVG boards share motion; canonical pieces and input stay on the committed position. */
export class PieceMotion{
  constructor(board,{cell='[data-square]',attribute='data-square',image='img'}={}){
    Object.assign(this,{board,cell,attribute,image});this.jobs=new Set();this.animations=new Set();this.layers=new Set();this.generation=0;
    board.classList.add('piece-motion-enabled');this.reduced=matchMedia('(prefers-reduced-motion: reduce)');
    this.listeners=new AbortController();const signal=this.listeners.signal;
    this.reduced.addEventListener('change',()=>this.cancel(),{signal});window.addEventListener('resize',()=>this.cancel(),{passive:true,signal});
    window.addEventListener('scroll',e=>{if(e.target===document||e.target===window||e.target instanceof Element&&e.target.contains(board))this.cancel()},{passive:true,capture:true,signal});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.cancel()},{signal});
  }
  destroy(){this.cancel();this.listeners.abort()}
  at(square){return [...this.board.querySelectorAll(this.cell)].find(cell=>cell.getAttribute(this.attribute)===square)?.querySelector(this.image)}
  snapshot(){
    const pieces=new Map();for(const cell of this.board.querySelectorAll(this.cell)){const node=cell.querySelector(this.image);if(!node)continue;
      const at=cell.getAttribute(this.attribute),job=[...this.jobs].find(job=>job.to===at),src=node.getAttribute('src')||node.getAttribute('href');
      pieces.set(at,{src,type:kind(src),rect:rectangle(job?.ghost||node)});
    }return pieces;
  }
  refresh(){for(const job of this.jobs){const next=this.at(job.to);if(next&&(next.getAttribute('src')||next.getAttribute('href'))!==job.src){this.cancel();return}if(next&&next!==job.target){job.target.style.opacity='';job.target=next;next.style.opacity='0'}}}
  cancel(){this.generation++;for(const a of this.animations)a.cancel();this.animations.clear();for(const job of this.jobs)job.target.style.opacity='';this.jobs.clear();for(const layer of this.layers)layer.remove();this.layers.clear()}
  bounds(){
    const r=this.board.getBoundingClientRect();let left=Math.max(0,r.left-8),top=Math.max(0,r.top-8),right=Math.min(innerWidth,r.right+8),bottom=Math.min(innerHeight,r.bottom+8);
    for(let node=this.board.parentElement;node&&node!==document.body;node=node.parentElement){const css=getComputedStyle(node),b=node.getBoundingClientRect();if(/auto|scroll|hidden|clip/.test(css.overflowX)){left=Math.max(left,b.left);right=Math.min(right,b.right)}if(/auto|scroll|hidden|clip/.test(css.overflowY)){top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom)}}
    return {left,top,width:Math.max(0,right-left),height:Math.max(0,bottom-top)};
  }
  layer(){const b=this.bounds();if(!b.width||!b.height)return null;const el=document.createElement('div');el.className='piece-motion-layer';el.setAttribute('aria-hidden','true');Object.assign(el.style,{left:b.left+'px',top:b.top+'px',width:b.width+'px',height:b.height+'px'});const css=getComputedStyle(this.board);el.style.setProperty('--piece-accent',css.getPropertyValue('--extra-accent')||'#819879');(this.board.closest('dialog')||document.body).append(el);this.layers.add(el);return {el,b}}
  ghost(layer,p,rect=p.rect,className='figure-travel'){const img=document.createElement('img');img.className=className;img.src=p.src;img.alt='';Object.assign(img.style,{left:rect.left-layer.b.left+'px',top:rect.top-layer.b.top+'px',width:rect.width+'px',height:rect.height+'px'});layer.el.append(img);return img}
  animate(node,frames,options){const a=node.animate(frames,{fill:'both',...options});this.animations.add(a);a.finished.then(()=>this.animations.delete(a),()=>{});return a.finished}
  async travel(layer,before,from,to,{dragOrigin,capture=false,drop=false}={}){
    const target=this.at(to),old=before.get(from);if(!target||!old&&!drop)return;
    const dest=rectangle(target),source=dragOrigin?{...old.rect,left:dragOrigin.x,top:dragOrigin.y}:old?.rect||{...dest,top:dest.top-dest.height*.45};
    const piece=old||{src:target.getAttribute('src')||target.getAttribute('href')},ghost=this.ghost(layer,piece,source),job={to,target,ghost,src:target.getAttribute('src')||target.getAttribute('href')},gen=this.generation;
    target.style.opacity='0';this.jobs.add(job);
    const knight=old?.type==='n',dx=dest.left+dest.width/2-source.left-source.width/2,dy=dest.top+dest.height/2-source.top-source.height/2,distance=Math.hypot(dx,dy),duration=dragOrigin?140:drop?260:Math.min(440,knight?370:240+distance*.22);
    try{
      const frames=drop?[{opacity:0,transform:'scale(.4)'},{opacity:1,transform:`translate(${dx}px,${dy+2}px) scale(1.08)`,offset:.75},{opacity:1,transform:`translate(${dx}px,${dy}px) scale(1)`}]:travelFrames(dx,dy,{knight,height:dest.height,dragged:!!dragOrigin});
      await this.animate(ghost,frames,{duration,easing:ease});if(gen!==this.generation)return;
      const promoted=old?.type==='p'&&kind(target.getAttribute('src')||target.getAttribute('href'))!=='p';
      if(promoted){ghost.remove();job.ghost=this.ghost(layer,{src:target.getAttribute('src')||target.getAttribute('href')},dest,'figure-promotion');await this.animate(job.ghost,[{opacity:0,transform:'translateY(-7px) scale(.7)',filter:'brightness(1.6)'},{opacity:1,transform:'scale(1.08)',offset:.7},{opacity:1,transform:'scale(1)',filter:'brightness(1)'}],{duration:220,easing:ease})}
      if(gen!==this.generation)return;
      const ring=document.createElement('span');ring.className='figure-landing'+(capture?' capture':'');Object.assign(ring.style,{left:dest.left-layer.b.left+'px',top:dest.top+dest.height*.76-layer.b.top+'px',width:dest.width+'px',height:dest.height*.19+'px'});layer.el.append(ring);
      this.animate(ring,[{opacity:.55,transform:'scale(.6)'},{opacity:0,transform:'scale(1.2)'}],{duration:220,easing:'ease-out'}).catch(()=>{});
    }catch{/* A newer move, view change or preference change may cancel decoration. */}
    finally{if(gen===this.generation)job.target.style.opacity='';this.jobs.delete(job);ghost.remove();if(job.ghost!==ghost)job.ghost.remove()}
  }
  async play(before,event,{dragOrigin}={}){
    this.cancel();if(this.reduced.matches||!before||!['move','drop'].includes(event?.type))return;
    const layer=this.layer();if(!layer)return;const gen=this.generation,tasks=[],old=before.get(event.from);
    let capturedAt=event.to,capture=!!event.capture||event.type==='move'&&before.has(event.to)&&event.from!==event.to;
    if(!before.has(capturedAt)&&old?.type==='p'&&/^[a-h][1-8]$/.test(event.from||'')&&event.from[0]!==event.to[0]){const enPassant=event.to[0]+event.from[1];if(before.has(enPassant)&&!this.at(enPassant)){capturedAt=enPassant;capture=true}}
    const victim=before.get(capturedAt);
    if(capture&&victim){const ghost=this.ghost(layer,victim,victim.rect,'figure-captured');tasks.push(this.animate(ghost,[{opacity:1,transform:'scale(1)'},{opacity:1,offset:.55},{opacity:0,transform:'translateY(7px) rotate(12deg) scale(.65)',filter:'blur(2px)'}],{duration:340,easing:'ease-in'}).catch(()=>{}))}
    tasks.push(this.travel(layer,before,event.from,event.to,{dragOrigin,capture,drop:event.type==='drop'}));
    if(event.rookFrom&&event.rookTo)tasks.push(this.travel(layer,before,event.rookFrom,event.rookTo));
    if(old?.type==='k'&&/^[a-h][1-8]$/.test(event.from)&&event.to?.[1]===event.from[1]&&Math.abs(event.from.charCodeAt(0)-event.to.charCodeAt(0))===2){const rank=event.from[1],kingSide=event.to[0]==='g';tasks.push(this.travel(layer,before,(kingSide?'h':'a')+rank,(kingSide?'f':'d')+rank))}
    await Promise.all(tasks);if(gen!==this.generation)return;
    // Let the landing shadow finish, then remove the complete scene.
    await new Promise(resolve=>setTimeout(resolve,240));layer.el.remove();this.layers.delete(layer.el);
  }
}
