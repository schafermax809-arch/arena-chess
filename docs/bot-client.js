export class BotClient{
  constructor({request,accept,seat}){Object.assign(this,{request,accept,seat});this.supported=typeof Worker!=='undefined';this.failed=false;this.worker=null;this.job=null;this.done=new Set()}
  get enabled(){return this.supported&&!this.failed}
  stop(){this.worker?.terminate();this.worker=null;this.job=null;clearTimeout(this.timeout)}
  update(state){
    const job=state.botJob;
    if(this.job&&(this.job.revision!==state.revision||this.job.round!==(state.round||1)||state.phase!=='playing'))this.stop();
    if(!this.enabled||!job||this.job?.id===job.id||this.done.has(job.id))return;
    this.stop();this.job=job;
    try{
      this.worker=new Worker(new URL('./bot-worker.js?v=bot-3',import.meta.url),{type:'module'});
      this.worker.onmessage=async e=>{
        if(this.job?.id!==e.data.id)return;
        if(!e.data.action){this.failed=true;this.stop();return}
        const current=this.job;this.done.add(current.id);if(this.done.size>40)this.done.delete(this.done.values().next().value);
        try{const {data,rtt}=await this.request(`/rooms/${this.seat.room}/bot-actions`,{method:'POST',token:this.seat.token,body:{id:current.id,revision:current.revision,round:current.round,action:e.data.action}});if(this.job?.id===current.id)this.accept(data,rtt)}catch{/* A changed board cancels this computation; the next poll obtains a fresh job. */}finally{if(this.job?.id===current.id)this.stop()}
      };
      this.worker.onerror=()=>{this.failed=true;this.stop()};this.timeout=setTimeout(()=>{this.failed=true;this.stop()},10000);
      this.worker.postMessage({id:job.id,seat:job.seat,state:job.state});
    }catch{this.failed=true;this.stop()}
  }
}
