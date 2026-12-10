import {BOT_VERSION} from './bot-tactics.js';
export const clientBotMode=s=>s.phase==='playing'&&!['fog','fogteams','missions'].includes(s.mode);
export function newBotJob(s,seat,actor,revision,now){return {seat,version:BOT_VERSION,job:{id:crypto.randomUUID(),actor,revision:revision+1,round:s.round||1,startedAt:now}}}
export function validBotJob(s,row,now){const plan=s.botPlan,j=plan?.job;return !!j&&plan.version===BOT_VERSION&&s.bots?.[plan.seat]&&j.revision===row.revision&&j.round===(s.round||1)&&now-j.startedAt<12000}
export function publicBotJob(s,row,actor,now,publicState){
  if(!validBotJob(s,row,now)||s.botPlan.job.actor!==actor)return {};
  const {job,seat}=s.botPlan,state=publicState(row,seat,now);delete state.replay;delete state.pings;state.turnStartedAt=now;
  if(state.fen){state.baseFen=state.fen;state.moves=[];state.scouts={w:false,b:false};state.revealed={w:[],b:[]}}
  return {botJob:{id:job.id,revision:row.revision,round:job.round,seat,state}};
}
