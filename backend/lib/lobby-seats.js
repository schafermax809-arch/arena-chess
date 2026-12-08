const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
function swap(s,from,to){
 const hashes=s.extra?.seatHashes||s.seatHashes;if(!hashes)fail(409,'Öffne zuerst eine neue Raum-Lobby.');
 [s.players[from],s.players[to]]=[s.players[to],s.players[from]];
 const a=hashes[from],b=hashes[to];if(b)hashes[from]=b;else delete hashes[from];if(a)hashes[to]=a;else delete hashes[to];
 const bots=s.bots||{},first=bots[from],second=bots[to];delete bots[from];delete bots[to];if(second)bots[from]=second;if(first)bots[to]=first;s.bots=bots;
 s.roomReady=Object.keys(bots);s.seatRequest=null;s.rematch=null;
}
export function applySeatAction(s,id,action,eventId){
 if(!s.lobby||s.phase!=='waiting'||s.roomVote)fail(409,'Wechselt Plätze in der Lobby, nachdem offene Modusvorschläge entschieden wurden.');
 if(action.type==='choose-seat'){
  if(s.seatRequest)fail(409,'Entscheidet oder beendet zuerst die offene Tauschanfrage.');
  const to=action.seat;if(!Object.hasOwn(s.players,to)||to===id)fail(400,'Wähle einen anderen gültigen Platz.');
  s.roomReady=Object.keys(s.bots||{});
  if(s.players[to]===null||s.bots?.[to])swap(s,id,to);else s.seatRequest={id:eventId,from:id,to};
 }else{
  const request=s.seatRequest;if(!request||request.id!==action.requestId)fail(409,'Diese Tauschanfrage ist nicht mehr aktuell.');
  if(action.accept===true){if(id!==request.to)fail(403,'Nur die angefragte Person kann den Tausch annehmen.');swap(s,request.from,request.to)}
  else{if(![request.from,request.to].includes(id))fail(403,'Diese Tauschanfrage ist nicht an dich gerichtet.');s.seatRequest=null}
 }
 s.lastEvent={id:eventId,type:action.type};
}
