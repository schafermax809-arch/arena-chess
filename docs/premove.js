/** One queued move, bound to its source and round. It never bypasses move validation. */
export class PremoveQueue{
  constructor(){this.value=null}
  clear(){const changed=!!this.value;this.value=null;return changed}
  set(state,action,identity,active){
    if(state.phase!=='playing'||state.mode==='realtime'||active||!identity)return false;
    this.value={action:structuredClone(action),identity,round:state.round||1};return true;
  }
  reconcile(state,{identity,active,legal,busy=false}){
    const queued=this.value;if(!queued)return {};
    if(state.phase!=='playing'||queued.round!==(state.round||1)){this.clear();return {cleared:true}}
    if(identity!==queued.identity){this.clear();return {cleared:true,invalid:true}}
    if(!active||busy)return {};
    this.clear();return legal?{action:queued.action}:{cleared:true,invalid:true};
  }
}
