/** Decoration only: the server's position is committed before any explosion starts. */
export class AtomicEffects{
  constructor(board,{onSound=()=>{},cellAttribute='data-extra-square'}={}){
    this.board=board;this.cellAttribute=cellAttribute;this.onSound=onSound;this.animations=new Set();this.timers=new Set();this.marked=new Set();
    this.stage=document.createElement('div');this.stage.className='extra-board-stage';board.before(this.stage);this.stage.append(board);
    this.layer=document.createElement('div');this.layer.className='atomic-fx-layer';this.layer.setAttribute('aria-hidden','true');this.stage.append(this.layer);
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)');
    this.listeners=new AbortController();const signal=this.listeners.signal;
    this.reduced.addEventListener('change',()=>this.clear(),{signal});window.addEventListener('resize',()=>this.clear(),{passive:true,signal});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.clear()},{signal});
  }
  destroy(){this.clear();this.listeners.abort()}
  snapshot(){return new Map([...this.board.querySelectorAll(`[${this.cellAttribute}] img`)].map(img=>[img.parentElement.getAttribute(this.cellAttribute),{src:img.getAttribute('src'),rect:img.getBoundingClientRect()}]))}
  clear(){for(const timer of this.timers)clearTimeout(timer);this.timers.clear();for(const animation of this.animations)animation.cancel();this.animations.clear();for(const cell of this.marked)cell.classList.remove('atomic-hit','atomic-survivor');this.marked.clear();this.layer.replaceChildren()}
  later(callback,delay){const timer=setTimeout(()=>{this.timers.delete(timer);callback()},delay);this.timers.add(timer)}
  animate(node,frames,options,remove=true){const a=node.animate(frames,{fill:'both',...options});this.animations.add(a);a.finished.then(()=>{this.animations.delete(a);if(remove)node.remove();else a.cancel()},()=>{});return a}
  node(className,x,y,size){const el=document.createElement('span');el.className=className;Object.assign(el.style,{left:x+'px',top:y+'px',width:size+'px',height:size+'px'});this.layer.append(el);return el}
  play(event,before,after){
    this.clear();const target=this.board.querySelector(`[${this.cellAttribute}="${event.to}"]`);if(!target||!event.explosion?.length)return;
    const stage=this.stage.getBoundingClientRect(),rect=target.getBoundingClientRect(),size=rect.width,cx=rect.left-stage.left+size/2,cy=rect.top-stage.top+rect.height/2;
    for(const at of event.explosion){const cell=this.board.querySelector(`[${this.cellAttribute}="${at}"]`);if(cell){cell.classList.add('atomic-hit');if(after[at]?.type==='p')cell.classList.add('atomic-survivor');this.marked.add(cell)}}
    if(this.reduced.matches){this.onSound();this.later(()=>this.clear(),420);return}
    const impact=140,small=stage.width<420,removed=[...before.keys()].filter(at=>at===event.from||event.explosion.includes(at)&&!after[at]).length,power=Math.min(1.7,1+Math.max(0,removed-2)*.13);
    this.later(()=>this.onSound(),impact);

    // The attacker reaches the square before the burst, while nearby victims remain briefly visible.
    const attacker=before.get(event.from);
    for(const[at,p]of before){if(after[at]||at===event.from||!event.explosion.includes(at))continue;
      const ghost=document.createElement('img');ghost.src=p.src;ghost.className='atomic-piece-ghost';Object.assign(ghost.style,{left:p.rect.left-stage.left+'px',top:p.rect.top-stage.top+'px',width:p.rect.width+'px',height:p.rect.height+'px'});this.layer.append(ghost);
      this.animate(ghost,[{opacity:1},{opacity:1,offset:.88},{opacity:0}],{duration:impact+35});
    }
    if(attacker){const ghost=document.createElement('img');ghost.src=attacker.src;ghost.className='atomic-piece-ghost';Object.assign(ghost.style,{left:attacker.rect.left-stage.left+'px',top:attacker.rect.top-stage.top+'px',width:attacker.rect.width+'px',height:attacker.rect.height+'px'});this.layer.append(ghost);const dx=cx-(attacker.rect.left-stage.left+attacker.rect.width/2),dy=cy-(attacker.rect.top-stage.top+attacker.rect.height/2);
      this.animate(ghost,[{transform:'translate(0,0) scale(1)',opacity:1},{transform:`translate(${dx}px,${dy}px) scale(.93)`,opacity:1,offset:.9},{transform:`translate(${dx}px,${dy}px) scale(.8)`,opacity:0}],{duration:impact+20,easing:'cubic-bezier(.45,.05,.8,.55)'});
    }

    // A brief hot front, rising fire and a fading ground scar make the blast read as an impact.
    const light=this.node('atomic-illumination',0,0,stage.width);light.style.height=stage.height+'px';light.style.background=`radial-gradient(circle at ${cx}px ${cy}px,#ffe7bba8,transparent 58%)`;
    this.animate(light,[{opacity:0},{opacity:.5,offset:.12},{opacity:0}],{duration:300,delay:impact});
    for(const kind of ['atomic-scorch','atomic-fracture']){
      const scar=this.node(kind,cx-size*1.45,cy-size*1.45,size*2.9);
      this.animate(scar,[{opacity:0,transform:'scale(.2)'},{opacity:kind==='atomic-scorch'?.45:.7,transform:'scale(1)',offset:.15},{opacity:.2,offset:.65},{opacity:0,transform:'scale(1.12)'}],{duration:1850,delay:impact,easing:'ease-out'});
    }
    for(let i=0;i<(small?3:5);i++){
      const angle=i/(small?3:5)*Math.PI*2,spread=size*.45,fireSize=size*(1+Math.random()*.6)*power;
      const fire=this.node('atomic-fire',cx-fireSize/2+Math.cos(angle)*spread,cy-fireSize/2+Math.sin(angle)*spread,fireSize);
      this.animate(fire,[{opacity:0,transform:'scale(.1)',filter:'brightness(1.6)'},{opacity:.9,transform:'scale(.75)',offset:.12},{opacity:.65,transform:`translate(${Math.cos(angle)*size*.3}px,${-size*.3}px) scale(1.15)`,offset:.4,filter:'brightness(.9)'},{opacity:0,transform:`translate(${Math.cos(angle)*size*.65}px,${-size*.9}px) scale(1.4)`,filter:'brightness(.45) blur(4px)'}],{duration:750+i*55,delay:impact+i*18,easing:'cubic-bezier(.08,.6,.3,1)'});
    }
    const coreSize=size*2.3*power,core=this.node('atomic-core',cx-coreSize/2,cy-coreSize/2,coreSize);
    this.animate(core,[{opacity:0,transform:'scale(.1)'},{opacity:1,transform:'scale(.8)',offset:.1},{opacity:.65,transform:'scale(1.2)',offset:.36},{opacity:0,transform:'scale(1.7)'}],{duration:560,delay:impact,easing:'ease-out'});
    for(let i=0;i<2;i++){
      const wave=this.node('atomic-wave',cx-size/2,cy-size/2,size);
      this.animate(wave,[{opacity:0,transform:'scale(.1)'},{opacity:1,transform:'scale(.8)',offset:.06},{opacity:.6,offset:.4},{opacity:0,transform:`scale(${(i?4.4:3.6)*Math.sqrt(power)})`}],{duration:680+i*200,delay:impact+i*90,easing:'cubic-bezier(.1,.55,.2,1)'});
    }
    const flare=this.node('atomic-flare',cx-size*1.6,cy-size*.12,size*3.2);flare.style.height=size*.24+'px';
    this.animate(flare,[{opacity:0,transform:'scaleX(.1)'},{opacity:.8,transform:'scaleX(1)',offset:.16},{opacity:0,transform:'scaleX(1.4)'}],{duration:410,delay:impact});
    this.animate(this.board,[{transform:'translate(0,0) scale(1)'},{transform:`translate(${-4*power}px,2px) scale(1.012)`,offset:.14},{transform:'translate(3px,-2px) scale(1.006)',offset:.32},{transform:'translate(-2px,1px)',offset:.53},{transform:'translate(1px,0)',offset:.74},{transform:'translate(0,0) scale(1)'}],{duration:340,delay:impact},false);

    // Radial sparks and slower embers give the impact a crisp front and a softer tail.
    for(let i=0;i<(small?22:36);i++){
      const angle=i/(small?22:36)*Math.PI*2+Math.random()*.2,length=size*(.7+Math.random()*1.7)*power,dx=Math.cos(angle)*length,dy=Math.sin(angle)*length;
      const spark=this.node('atomic-spark'+(i%3===0?' atomic-ember':''),cx,cy,i%3===0?3:2);spark.style.height=(i%3===0?3:8)+'px';const rotation=angle*180/Math.PI+90;
      this.animate(spark,[{opacity:0,transform:`translate(-50%,-50%) rotate(${rotation}deg) scale(.4)`},{opacity:1,offset:.04},{opacity:.9,offset:.4},{opacity:0,transform:`translate(${dx}px,${dy+size*.45}px) rotate(${rotation+40}deg) scale(.1)`}],{duration:650+Math.random()*850,delay:impact+Math.random()*80,easing:'cubic-bezier(.08,.55,.3,1)'});
    }
    for(let i=0;i<3;i++){
      const smoke=this.node('atomic-smoke',cx-size*.6,cy-size*.6,size*1.2),dx=(i-1)*size*.6;
      this.animate(smoke,[{opacity:0,transform:'scale(.25)'},{opacity:.34,offset:.25},{opacity:0,transform:`translate(${dx}px,${-size*1.1}px) scale(${2*power})`}],{duration:1450,delay:impact+210+i*75,easing:'ease-out'});
    }

    const clips=small?['polygon(0 0,100% 0,44% 46%)','polygon(0 0,44% 46%,45% 100%,0 100%)','polygon(100% 0,100% 100%,45% 100%,44% 46%)']:['polygon(0 0,54% 0,44% 46%,0 32%)','polygon(54% 0,100% 0,100% 40%,44% 46%)','polygon(0 32%,44% 46%,36% 76%,0 100%)','polygon(44% 46%,100% 40%,100% 100%,68% 76%)','polygon(36% 76%,44% 46%,68% 76%,100% 100%,0 100%)'];
    for(const[at,p]of before){if(at!==event.from&&(!event.explosion.includes(at)||after[at]))continue;
      const x=at===event.from?cx-p.rect.width/2:p.rect.left-stage.left,y=at===event.from?cy-p.rect.height/2:p.rect.top-stage.top;
      for(const[i,clip]of clips.entries()){
        const shard=document.createElement('img');shard.src=p.src;shard.className='atomic-piece-shard';Object.assign(shard.style,{left:x+'px',top:y+'px',width:p.rect.width+'px',height:p.rect.height+'px',clipPath:clip});this.layer.append(shard);
        const angle=Math.atan2(y+p.rect.height/2-cy,x+p.rect.width/2-cx)+(i-clips.length/2)*.7,dx=Math.cos(angle)*size*(.6+Math.random()*.9)*power,dy=Math.sin(angle)*size*.9*power,spin=(i%2?1:-1)*(45+Math.random()*95);
        this.animate(shard,[{opacity:0,transform:'translate(0,0) scale(1)',filter:'brightness(1.5)'},{opacity:1,offset:.035},{opacity:.8,transform:`translate(${dx*.6}px,${dy-size*.2}px) rotate(${spin*.5}deg) scale(.8)`,offset:.45,filter:'brightness(.85)'},{opacity:0,transform:`translate(${dx}px,${dy+size*.8}px) rotate(${spin}deg) scale(.15)`,filter:'brightness(.5)'}],{duration:650+Math.random()*300,delay:impact,easing:'ease-out'});
      }
    }
    this.later(()=>this.clear(),2200);
  }
}
