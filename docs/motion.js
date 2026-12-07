const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease='cubic-bezier(.22,.8,.25,1)';
const tones={move:[360,290],capture:[180,110],atomic:[80,55,35],teleport:[240,480,720],swap:[420,560],recall:[330,440,660],scan:[520,650],portal:[280,420,630],start:[330,440,550]};

/** All effects are decoration. The chess position always commits before animation. */
export class ArenaMotion {
  constructor(){
    this.busy=false;this.generation=0;this.effects=new Set();this.hidden=new Set();this.soundEnabled=false;this.audio=null;this.dragOrigin=null;
    this.board=document.querySelector('#board');
    this.layer=document.createElement('div');this.layer.className='effects-layer';this.layer.setAttribute('aria-hidden','true');this.board.parentElement.append(this.layer);
    this.announcement=document.createElement('div');this.announcement.className='game-announcement';this.announcement.setAttribute('aria-hidden','true');document.querySelector('.board-card').append(this.announcement);
    const sound=document.querySelector('#sound');
    sound.onclick=()=>{this.soundEnabled=!this.soundEnabled;this.sound('start');this.updateSoundButton()};this.updateSoundButton();
    document.addEventListener('pointermove',event=>{const card=event.target.closest('.mode-card,.launcher');if(!card||event.pointerType==='touch')return;const r=card.getBoundingClientRect();card.style.setProperty('--pointer-x',`${(event.clientX-r.left)/r.width*100}%`);card.style.setProperty('--pointer-y',`${(event.clientY-r.top)/r.height*100}%`)},{passive:true});
  }
  updateSoundButton(){const b=document.querySelector('#sound');b.setAttribute('aria-pressed',String(this.soundEnabled));b.setAttribute('aria-label',this.soundEnabled?'Ton ausschalten':'Ton einschalten');b.title=this.soundEnabled?'Ton ausschalten':'Ton einschalten';b.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/>${this.soundEnabled?'<path d="M17 8c3 2 3 6 0 8M19 5c5 4 5 10 0 14"/>':'<path d="m17 9 5 6m0-6-5 6"/>'}</svg>`}
  sound(kind='move'){
    if(!this.soundEnabled)return;
    try{
      this.audio??=new (window.AudioContext||window.webkitAudioContext)();this.audio.resume();
      const start=this.audio.currentTime;
      if(kind==='atomic'){
        const length=Math.floor(this.audio.sampleRate*.45),buffer=this.audio.createBuffer(1,length,this.audio.sampleRate),data=buffer.getChannelData(0);
        for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*(1-i/length);
        const noise=this.audio.createBufferSource(),filter=this.audio.createBiquadFilter(),noiseGain=this.audio.createGain();noise.buffer=buffer;filter.type='lowpass';filter.frequency.setValueAtTime(1900,start);filter.frequency.exponentialRampToValueAtTime(160,start+.4);noiseGain.gain.setValueAtTime(.085,start);noiseGain.gain.exponentialRampToValueAtTime(.0001,start+.44);noise.connect(filter);filter.connect(noiseGain);noiseGain.connect(this.audio.destination);noise.start(start);noise.stop(start+.45);
        const bass=this.audio.createOscillator(),bassGain=this.audio.createGain();bass.type='triangle';bass.frequency.setValueAtTime(105,start);bass.frequency.exponentialRampToValueAtTime(30,start+.32);bassGain.gain.setValueAtTime(.07,start);bassGain.gain.exponentialRampToValueAtTime(.0001,start+.4);bass.connect(bassGain);bassGain.connect(this.audio.destination);bass.start(start);bass.stop(start+.42);return;
      }
      (tones[kind]||tones.move).forEach((frequency,i)=>{const osc=this.audio.createOscillator(),gain=this.audio.createGain();osc.type=kind==='capture'?'triangle':'sine';osc.frequency.setValueAtTime(frequency,start+i*.055);osc.frequency.exponentialRampToValueAtTime(frequency*.8,start+i*.055+.12);gain.gain.setValueAtTime(.0001,start+i*.055);gain.gain.exponentialRampToValueAtTime(.045,start+i*.055+.008);gain.gain.exponentialRampToValueAtTime(.0001,start+i*.055+.17);osc.connect(gain);gain.connect(this.audio.destination);osc.start(start+i*.055);osc.stop(start+i*.055+.19)});
    }catch{this.soundEnabled=false;this.updateSoundButton()}
  }
  snapshot(){const entries=new Map();for(const square of this.board.querySelectorAll('[data-square]')){const piece=square.querySelector('.piece');if(piece)entries.set(square.dataset.square,{src:piece.src,rect:piece.getBoundingClientRect()})}return entries}
  rect(square){return this.board.querySelector(`[data-square="${square}"]`)?.getBoundingClientRect()}
  localRect(rect){const r=this.board.getBoundingClientRect();return {x:rect.left-r.left,y:rect.top-r.top,w:rect.width,h:rect.height}}
  track(node,frames,options){
    const animation=node.animate(frames,{easing:ease,fill:'both',...options});this.effects.add(animation);
    animation.finished.catch(()=>{}).finally(()=>{this.effects.delete(animation);node.remove()});return animation;
  }
  hide(piece){if(piece){piece.style.visibility='hidden';this.hidden.add(piece)}}
  show(piece){if(piece){piece.style.visibility='';this.hidden.delete(piece)}}
  ghost(src,rect){const ghost=document.createElement('img');ghost.src=src;ghost.alt='';ghost.className='fx-ghost';const r=this.localRect(rect);Object.assign(ghost.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px'});this.layer.append(ghost);return ghost}
  cancel(){this.generation++;for(const a of this.effects)a.cancel();this.effects.clear();for(const node of this.hidden)this.show(node);this.layer.replaceChildren();this.announcement.replaceChildren();this.busy=false;this.dragOrigin=null;this.board.removeAttribute('aria-busy')}
  async sequence(task){if(reduced()){this.dragOrigin=null;return}const gen=this.generation;this.busy=true;this.board.setAttribute('aria-busy','true');try{await task()}catch{/* A reset may cancel an in-flight effect. */}finally{if(gen===this.generation){for(const node of this.hidden)this.show(node);this.busy=false;this.board.removeAttribute('aria-busy')}}}
  async slide(before,from,to,{capture=false,portalEntry=null}={}){
    this.sound(portalEntry?'portal':capture?'capture':'move');
    const old=before.get(from),target=this.board.querySelector(`[data-square="${to}"] .piece`);if(!old||!target||reduced()){this.dragOrigin=null;return}
    const wasDragged=!!this.dragOrigin;
    const source=this.dragOrigin?{left:this.dragOrigin.x,top:this.dragOrigin.y,width:old.rect.width,height:old.rect.height}:old.rect;this.dragOrigin=null;
    await this.sequence(async()=>{
      this.hide(target);const ghost=this.ghost(old.src,source),origin=this.localRect(source),dest=this.localRect(target.getBoundingClientRect());
      if(capture)this.burst(portalEntry||to,'capture');
      if(portalEntry){const rect=this.rect(portalEntry),entry=this.localRect(rect),dx=entry.x+(entry.w-origin.w)/2-origin.x,dy=entry.y+(entry.h-origin.h)/2-origin.y;
        await this.track(ghost,[{transform:'translate(0,0) scale(1)',opacity:1},{transform:`translate(${dx}px,${dy}px) scale(1.05)`,offset:.65,opacity:1},{transform:`translate(${dx}px,${dy}px) scale(.05) rotate(35deg)`,opacity:0}],{duration:420}).finished;
        this.burst(portalEntry,'portal');this.burst(to,'portal');this.announce('Durchs Portal',`${portalEntry} · ${to}`,'portal');
        target.animate([{opacity:0,transform:'scale(.1) rotate(-25deg)',filter:'blur(8px)'},{opacity:1,transform:'scale(1.12)',filter:'blur(0)'},{opacity:1,transform:'scale(1)'}],{duration:420,easing:ease});this.show(target);
      }else{
        const dx=dest.x-origin.x,dy=dest.y-origin.y;
        await this.track(ghost,[{transform:'translate(0,0) scale(1)'},{transform:`translate(${dx*.55}px,${dy*.55-8}px) scale(1.09)`,offset:.55},{transform:`translate(${dx}px,${dy}px) scale(1)`}],{duration:wasDragged?140:280}).finished;this.show(target);this.ring(to,'land');
      }
    });
  }
  async teleport(before,from,to){
    this.sound('teleport');if(reduced())return;
    await this.sequence(async()=>{const old=before.get(from),target=this.board.querySelector(`[data-square="${to}"] .piece`);if(!target)return;this.hide(target);this.burst(from,'teleport');this.announce('Teleport','Ein neuer Winkel.','teleport');
      if(old){const ghost=this.ghost(old.src,old.rect);await this.track(ghost,[{transform:'scale(1)',opacity:1},{transform:'scale(1.18)',opacity:1,offset:.3},{transform:'scale(.04) rotate(65deg)',filter:'blur(5px)',opacity:0}],{duration:300}).finished}
      this.burst(to,'teleport');this.show(target);target.animate([{transform:'scale(.05) rotate(-45deg)',opacity:0,filter:'blur(8px)'},{transform:'scale(1.15)',opacity:1,filter:'blur(0)',offset:.7},{transform:'scale(1)',opacity:1}],{duration:430,easing:ease});
    });
  }
  async swap(before,a,b){
    this.sound('swap');if(reduced())return;this.announce('Figurentausch','Neue Position. Neuer Plan.','swap');
    await this.sequence(async()=>{const animations=[];for(const [from,to,arc] of [[a,b,-28],[b,a,28]]){const old=before.get(from),target=this.board.querySelector(`[data-square="${to}"] .piece`);if(!old||!target)continue;this.hide(target);const ghost=this.ghost(old.src,old.rect),o=this.localRect(old.rect),d=this.localRect(target.getBoundingClientRect()),dx=d.x-o.x,dy=d.y-o.y;animations.push(this.track(ghost,[{transform:'translate(0,0)'},{transform:`translate(${dx/2}px,${dy/2+arc}px) scale(1.14)`,offset:.5},{transform:`translate(${dx}px,${dy}px) scale(1)`}],{duration:470}).finished)}await Promise.all(animations);this.ring(a,'teleport');this.ring(b,'teleport')});
  }
  recall(to){this.sound('recall');if(reduced())return;this.announce('Wiederkehr','Zurück im Spiel.','recall');this.burst(to,'recall');const piece=this.board.querySelector(`[data-square="${to}"] .piece`);piece?.animate([{opacity:0,transform:'translateY(-28px) scale(.5)',filter:'blur(6px)'},{opacity:1,transform:'translateY(3px) scale(1.08)',filter:'blur(0)',offset:.7},{transform:'translateY(0) scale(1)'}],{duration:620,easing:ease})}
  scan(center){this.sound('scan');if(reduced())return;this.ring(center,'scan');this.announce('Aufklärung','Ein Blick hinter den Nebel.','scan');for(const tile of this.board.querySelectorAll('.scanned'))tile.animate([{filter:'brightness(1.5)'},{filter:'brightness(1)'}],{duration:850,easing:'ease-out'})}
  ring(square,kind='portal'){
    if(reduced())return;const rect=this.rect(square);if(!rect)return;const r=this.localRect(rect),ring=document.createElement('span');ring.className=`fx-ring ${kind}`;Object.assign(ring.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px'});this.layer.append(ring);this.track(ring,[{transform:'scale(.2)',opacity:.95},{transform:`scale(${kind==='scan'?4:1.75})`,opacity:0}],{duration:kind==='scan'?1000:650});
  }
  burst(square,kind='teleport'){
    if(reduced())return;this.ring(square,kind);const rect=this.rect(square);if(!rect)return;const r=this.localRect(rect),count=kind==='capture'?9:17;
    for(let i=0;i<count;i++){const p=document.createElement('span');p.className=`fx-particle ${kind}`;Object.assign(p.style,{left:r.x+r.w/2+'px',top:r.y+r.h/2+'px'});this.layer.append(p);const angle=i/count*Math.PI*2,length=r.w*(.35+Math.random()*.55);this.track(p,[{transform:'translate(-50%,-50%) scale(1)',opacity:1},{transform:`translate(${Math.cos(angle)*length}px,${Math.sin(angle)*length}px) scale(.15)`,opacity:0}],{duration:550+Math.random()*240,delay:Math.random()*55,easing:'cubic-bezier(.1,.6,.3,1)'})}
  }
  announce(title,subtitle,kind='portal'){
    if(reduced())return;this.announcement.innerHTML=`<span class="announcement-symbol">${kind==='recall'?'✦':kind==='scan'?'◎':'◇'}</span><div><strong></strong><span></span></div>`;this.announcement.querySelector('strong').textContent=title;this.announcement.querySelector('strong').nextElementSibling.textContent=subtitle;this.announcement.className='game-announcement '+kind;this.announcement.getAnimations().forEach(a=>a.cancel());this.announcement.animate([{opacity:0,transform:'translate(-50%,-14px) scale(.96)'},{opacity:1,transform:'translate(-50%,0) scale(1)',offset:.15},{opacity:1,transform:'translate(-50%,0) scale(1)',offset:.76},{opacity:0,transform:'translate(-50%,-6px) scale(.98)'}],{duration:1800,easing:ease,fill:'both'});
  }
  shift(){this.sound('portal');if(reduced())return;this.announce('Die Wege ändern sich','Neue Portale sind geöffnet.','portal');for(const tile of this.board.querySelectorAll('.portal'))this.burst(tile.dataset.square,'portal')}
  enter(selector){if(reduced())return;document.querySelector(selector)?.animate([{opacity:0,transform:'translateY(15px)'},{opacity:1,transform:'translateY(0)'}],{duration:480,easing:ease})}
  start(){this.cancel();this.sound('start');this.enter('#game-view');if(reduced())return;for(const [i,piece]of [...this.board.querySelectorAll('.piece')].entries())piece.animate([{opacity:0,transform:'translateY(-12px) scale(.7)'},{opacity:1,transform:'translateY(0) scale(1)'}],{duration:430,delay:i*12,easing:ease,fill:'backwards'})}
}
