/** Decoration only: the server's position is committed before any explosion starts. */
export class AtomicEffects{
  constructor(board,{onSound=()=>{}}={}){
    this.board=board;this.onSound=onSound;this.animations=new Set();this.timers=new Set();this.marked=new Set();
    this.stage=document.createElement('div');this.stage.className='extra-board-stage';board.before(this.stage);this.stage.append(board);
    this.layer=document.createElement('div');this.layer.className='atomic-fx-layer';this.layer.setAttribute('aria-hidden','true');this.stage.append(this.layer);
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced.addEventListener('change',()=>this.clear());window.addEventListener('resize',()=>this.clear(),{passive:true});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.clear()});
  }
  snapshot(){return new Map([...this.board.querySelectorAll('[data-extra-square] img')].map(img=>[img.parentElement.dataset.extraSquare,{src:img.getAttribute('src'),rect:img.getBoundingClientRect()}]))}
  clear(){for(const timer of this.timers)clearTimeout(timer);this.timers.clear();for(const animation of this.animations)animation.cancel();this.animations.clear();for(const cell of this.marked)cell.classList.remove('atomic-hit','atomic-survivor');this.marked.clear();this.layer.replaceChildren()}
  later(callback,delay){const timer=setTimeout(()=>{this.timers.delete(timer);callback()},delay);this.timers.add(timer)}
  animate(node,frames,options,remove=true){const a=node.animate(frames,{fill:'both',...options});this.animations.add(a);a.finished.then(()=>{this.animations.delete(a);if(remove)node.remove();else a.cancel()},()=>{});return a}
  node(className,x,y,size){const el=document.createElement('span');el.className=className;Object.assign(el.style,{left:x+'px',top:y+'px',width:size+'px',height:size+'px'});this.layer.append(el);return el}
  play(event,before,after){
    this.clear();const target=this.board.querySelector(`[data-extra-square="${event.to}"]`);if(!target||!event.explosion?.length)return;
    const stage=this.stage.getBoundingClientRect(),rect=target.getBoundingClientRect(),size=rect.width,cx=rect.left-stage.left+size/2,cy=rect.top-stage.top+rect.height/2;
    for(const at of event.explosion){const cell=this.board.querySelector(`[data-extra-square="${at}"]`);if(cell){cell.classList.add('atomic-hit');if(after[at]?.type==='p')cell.classList.add('atomic-survivor');this.marked.add(cell)}}
    if(this.reduced.matches){this.onSound();this.later(()=>this.clear(),420);return}
    const impact=170,small=stage.width<420;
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

    const core=this.node('atomic-core',cx-size,cy-size,size*2);
    this.animate(core,[{opacity:0,transform:'scale(.1)'},{opacity:.95,transform:'scale(.65)',offset:.13},{opacity:.5,transform:'scale(1.3)',offset:.43},{opacity:0,transform:'scale(1.7)'}],{duration:600,delay:impact,easing:'ease-out'});
    for(let i=0;i<2;i++){
      const wave=this.node('atomic-wave',cx-size/2,cy-size/2,size);
      this.animate(wave,[{opacity:0,transform:'scale(.1)'},{opacity:.85,transform:'scale(.8)',offset:.08},{opacity:.4,offset:.45},{opacity:0,transform:`scale(${i?3.7:3.1})`}],{duration:650+i*170,delay:impact+i*95,easing:'cubic-bezier(.1,.55,.2,1)'});
    }
    const flare=this.node('atomic-flare',cx-size*1.6,cy-size*.12,size*3.2);flare.style.height=size*.24+'px';
    this.animate(flare,[{opacity:0,transform:'scaleX(.1)'},{opacity:.8,transform:'scaleX(1)',offset:.16},{opacity:0,transform:'scaleX(1.4)'}],{duration:410,delay:impact});
    this.animate(this.board,[{transform:'translate(0,0)'},{transform:'translate(-3px,1px)',offset:.18},{transform:'translate(2px,-2px)',offset:.38},{transform:'translate(-1px,1px)',offset:.62},{transform:'translate(0,0)'}],{duration:260,delay:impact},false);

    // Radial sparks and slower embers give the impact a crisp front and a softer tail.
    for(let i=0;i<(small?18:28);i++){
      const angle=i/(small?18:28)*Math.PI*2+Math.random()*.2,length=size*(.5+Math.random()*1.3),dx=Math.cos(angle)*length,dy=Math.sin(angle)*length;
      const spark=this.node('atomic-spark'+(i%3===0?' atomic-ember':''),cx,cy,i%3===0?3:2);spark.style.height=(i%3===0?3:8)+'px';const rotation=angle*180/Math.PI+90;
      this.animate(spark,[{opacity:0,transform:`translate(-50%,-50%) rotate(${rotation}deg) scale(.4)`},{opacity:1,offset:.06},{opacity:.8,offset:.35},{opacity:0,transform:`translate(${dx}px,${dy+size*.3}px) rotate(${rotation+40}deg) scale(.1)`}],{duration:500+Math.random()*550,delay:impact+Math.random()*65,easing:'cubic-bezier(.08,.55,.3,1)'});
    }
    for(let i=0;i<3;i++){
      const smoke=this.node('atomic-smoke',cx-size*.6,cy-size*.6,size*1.2),dx=(i-1)*size*.6;
      this.animate(smoke,[{opacity:0,transform:'scale(.25)'},{opacity:.2,offset:.25},{opacity:0,transform:`translate(${dx}px,${-size*.7}px) scale(1.8)`}],{duration:1100,delay:impact+100+i*70,easing:'ease-out'});
    }

    const clips=small?['polygon(0 0,100% 0,0 100%)','polygon(100% 0,100% 100%,0 100%)']:['polygon(0 0,50% 0,50% 50%,0 50%)','polygon(50% 0,100% 0,100% 50%,50% 50%)','polygon(0 50%,50% 50%,50% 100%,0 100%)','polygon(50% 50%,100% 50%,100% 100%,50% 100%)'];
    for(const[at,p]of before){if(at!==event.from&&(!event.explosion.includes(at)||after[at]))continue;
      const x=at===event.from?cx-p.rect.width/2:p.rect.left-stage.left,y=at===event.from?cy-p.rect.height/2:p.rect.top-stage.top;
      for(const[i,clip]of clips.entries()){
        const shard=document.createElement('img');shard.src=p.src;shard.className='atomic-piece-shard';Object.assign(shard.style,{left:x+'px',top:y+'px',width:p.rect.width+'px',height:p.rect.height+'px',clipPath:clip});this.layer.append(shard);
        const angle=Math.atan2(y+p.rect.height/2-cy,x+p.rect.width/2-cx)+(i-clips.length/2)*.7,dx=Math.cos(angle)*size*(.35+Math.random()*.7),dy=Math.sin(angle)*size*.65,spin=(i%2?1:-1)*(25+Math.random()*65);
        this.animate(shard,[{opacity:0,transform:'translate(0,0) scale(1)',filter:'brightness(1.5)'},{opacity:1,offset:.035},{opacity:.8,transform:`translate(${dx*.6}px,${dy-size*.2}px) rotate(${spin*.5}deg) scale(.8)`,offset:.45,filter:'brightness(.85)'},{opacity:0,transform:`translate(${dx}px,${dy+size*.8}px) rotate(${spin}deg) scale(.15)`,filter:'brightness(.5)'}],{duration:650+Math.random()*300,delay:impact,easing:'ease-out'});
      }
    }
    this.later(()=>this.clear(),1550);
  }
}
