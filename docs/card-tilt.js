/** Delegation also covers cards rebuilt by filters, selections and online lobby updates. */
export function initCardTilt(){
  const selector='#home-view .mode-catalog button,#room-view .room-mode-card';
  const enabled=matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const properties=['--tilt-x','--tilt-y','--tilt-lift','--tilt-light-x','--tilt-light-y','--tilt-art-x','--tilt-art-y'];
  let active=null,bounds=null,frame=0,point=null;

  function reset(){
    cancelAnimationFrame(frame);frame=0;
    if(active){
      active.classList.remove('tilt-active');
      for(const property of properties)active.style.removeProperty(property);
    }
    active=null;bounds=null;point=null;
  }

  function paint(){
    frame=0;
    if(!active?.isConnected||active.disabled||!enabled.matches){reset();return}
    const x=Math.max(0,Math.min(1,(point.x-bounds.left)/bounds.width));
    const y=Math.max(0,Math.min(1,(point.y-bounds.top)/bounds.height));
    active.style.setProperty('--tilt-x',`${((.5-y)*14).toFixed(2)}deg`);
    active.style.setProperty('--tilt-y',`${((x-.5)*14).toFixed(2)}deg`);
    active.style.setProperty('--tilt-lift','-5px');
    active.style.setProperty('--tilt-light-x',`${(x*100).toFixed(1)}%`);
    active.style.setProperty('--tilt-light-y',`${(y*100).toFixed(1)}%`);
    active.style.setProperty('--tilt-art-x',`${((x-.5)*8).toFixed(2)}px`);
    active.style.setProperty('--tilt-art-y',`${((y-.5)*8).toFixed(2)}px`);
    active.classList.add('tilt-active');
  }

  function follow(event){
    if(!enabled.matches||event.pointerType==='touch'||document.querySelector('dialog[open]')){reset();return}
    const card=event.target instanceof Element?event.target.closest(selector):null;
    if(!card||card.disabled){if(active)reset();return}
    if(card!==active){
      reset();active=card;active.classList.add('tilt-card');
      // Measure before rotation; transformed bounds would make the card wobble under the pointer.
      bounds=card.getBoundingClientRect();
    }
    point={x:event.clientX,y:event.clientY};
    if(!frame)frame=requestAnimationFrame(paint);
  }

  document.addEventListener('pointerover',follow,{passive:true});
  document.addEventListener('pointermove',follow,{passive:true});
  document.addEventListener('pointerout',event=>{
    if(active&&(!(event.relatedTarget instanceof Node)||!active.contains(event.relatedTarget)))reset();
  },{passive:true});
  document.addEventListener('pointercancel',reset,{passive:true});
  document.addEventListener('pointerdown',event=>{if(event.pointerType==='touch')reset()},{passive:true});
  document.addEventListener('click',reset);
  document.addEventListener('keydown',event=>{if(event.key==='Tab'||event.key==='Escape')reset()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()});
  window.addEventListener('blur',reset);
  window.addEventListener('resize',reset,{passive:true});
  window.addEventListener('scroll',reset,{passive:true,capture:true});
  enabled.addEventListener('change',reset);
}
