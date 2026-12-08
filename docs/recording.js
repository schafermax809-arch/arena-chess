import {Chess} from './vendor/chess.js';
const copy=value=>structuredClone(value),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fromFen=fen=>Object.fromEntries(new Chess(fen).board().flat().filter(Boolean).map(({square,type,color})=>[square,{type,color}]));
const select=(source,keys)=>Object.fromEntries(keys.filter(k=>source[k]!==undefined).map(k=>[k,copy(source[k])]));
/** A recording contains positions and variant state, never credentials, clocks or hidden missions. */
export function replayPosition(s){
 const position={mode:s.mode,turn:s.turn,plies:s.plies||0,phase:s.phase,boards:{}};
 if(s.multi){position.boards.main=copy(s.multi.board);position.multi=select(s.multi,['geometry','layout','alive','hp','scores','bounty','flags','effects','coins','reserves']);}
 else if(s.extra){for(const[id,b]of Object.entries(s.extra.boards))position.boards[id]=b.pieces?copy(b.pieces):fromFen(b.fen);position.extra=select(s.extra,['ring','holding','pockets']);}
 else if(s.fen){position.boards.main=fromFen(s.fen);position.duel=select(s,['portalIndex','abilities']);}
 return position;
}
export function startRecording(s){if(!s.recording&&s.phase==='playing'){const initial=replayPosition(s);s.recording={version:1,initial,tail:copy(initial),frames:[]}}}
export function appendRecording(s){
 if(!s.recording)return;const next=replayPosition(s),before=s.recording.tail,frame={set:{},boards:{}};
 for(const key of Object.keys(next))if(key!=='boards'&&!same(next[key],before[key]))frame.set[key]=copy(next[key]);
 for(const[id,board]of Object.entries(next.boards)){
  const old=before.boards[id]||{},put=Object.fromEntries(Object.entries(board).filter(([at,p])=>!same(p,old[at]))),remove=Object.keys(old).filter(at=>!Object.hasOwn(board,at));
  if(Object.keys(put).length||remove.length)frame.boards[id]={put:copy(put),remove};
 }
 if(!Object.keys(frame.set).length&&!Object.keys(frame.boards).length)return;
 const event=s.lastEvent||{};frame.event=select(event,['id','type','from','to','exit','color','board','capture','explosion','rookFrom','rookTo']);
 frame.label=({timeout:'Zeit abgelaufen',resign:'Aufgabe'}[event.type])||s.actions?.at(-1)?.special||s.actions?.at(-1)?.san||'Stellung aktualisiert';
 s.recording.frames.push(frame);s.recording.tail=next;
}
export function publicRecording(s){if(s.phase!=='finished'||!s.recording)return undefined;const{version,initial,frames}=s.recording;return {version,initial,frames}}
export function applyReplayFrame(position,frame){
 const next=copy(position);Object.assign(next,copy(frame.set));for(const[id,patch]of Object.entries(frame.boards)){next.boards[id]||={};for(const at of patch.remove)delete next.boards[id][at];Object.assign(next.boards[id],copy(patch.put))}return next;
}
export function replayAt(recording,index){let p=copy(recording.initial);for(let i=0;i<Math.min(index,recording.frames.length);i++)p=applyReplayFrame(p,recording.frames[i]);return p}
export function localRecording(states,mode){
 const s={...states[0],mode,phase:'playing'};startRecording(s);for(const state of states.slice(1)){Object.assign(s,state,{mode});appendRecording(s)}return publicRecording({...s,phase:'finished'});
}
