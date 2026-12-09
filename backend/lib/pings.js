import {pingTeam,validPingSquare,PING_TTL,PING_INTERVAL,PING_KINDS} from '../../docs/ping-rules.js';
import {partyVision} from '../../docs/party-rules.js';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
export async function listPings(db,room,s,seat,now){
  const team=pingTeam(s,seat);
  if(team===null||s.phase!=='playing'||s.lobby)return [];
  // Aggregate avoids relying on D1's .all() in the local database adapter.
  const row=await db.prepare(`SELECT json_group_array(json_object('id',id,'seat',seat,'kind',kind,'board',board,'from',from_square,'to',to_square,'createdAt',created_at,'expiresAt',expires_at)) AS pings FROM (SELECT * FROM arena_pings WHERE room=?1 AND round=?2 AND team=?3 AND expires_at>?4 ORDER BY created_at DESC LIMIT 12)`).bind(room,s.round||1,team,now).first();
  return JSON.parse(row?.pings||'[]').reverse();
}
export async function sendPing(db,room,s,seat,body,now){
  const team=pingTeam(s,seat);
  if(team===null)fail(403,'In diesem Modus hast du kein Team für Pings.');
  if(s.phase!=='playing'||s.lobby||s.roomVote||s.multi?.alive?.[seat]===false)fail(409,'Pings sind nur während deiner laufenden Partie möglich.');
  if(body.round!==(s.round||1))fail(409,'Dieser Ping gehört zu einer anderen Partie.');
  if(typeof body.id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(body.id)||!PING_KINDS.includes(body.kind))fail(400,'Dieser Ping ist ungültig.');
  if(!validPingSquare(s,body.board,body.to)||(body.kind==='move'&&(!validPingSquare(s,body.board,body.from)||body.from===body.to)))fail(400,'Wähle ein gültiges Feld auf dem Brett.');
  if(s.mode==='fogteams'){
    const visible=partyVision(s,seat);
    if(!visible.has(body.to)||(body.kind==='move'&&!visible.has(body.from)))fail(403,'Du kannst nur sichtbare Felder markieren.');
  }
  const duplicate=await db.prepare('SELECT * FROM arena_pings WHERE id=?1').bind(body.id).first();
  if(duplicate){if(duplicate.room!==room||duplicate.seat!==seat||duplicate.round!==(s.round||1))fail(409,'Diese Ping-Kennung wurde bereits verwendet.');return listPings(db,room,s,seat,now)}
  await db.prepare('DELETE FROM arena_pings WHERE expires_at<=?1').bind(now).run();
  const result=await db.prepare(`INSERT INTO arena_pings (id,room,round,seat,team,kind,board,from_square,to_square,created_at,expires_at) SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11 WHERE NOT EXISTS (SELECT 1 FROM arena_pings WHERE room=?2 AND round=?3 AND seat=?4 AND created_at>?12) ON CONFLICT(id) DO NOTHING`).bind(body.id,room,s.round||1,seat,team,body.kind,body.board,body.kind==='move'?body.from:null,body.to,now,now+PING_TTL,now-PING_INTERVAL).run();
  if(!result.meta.changes){const retry=await db.prepare('SELECT * FROM arena_pings WHERE id=?1').bind(body.id).first();if(!retry||retry.room!==room||retry.seat!==seat||retry.round!==(s.round||1))fail(429,'Einen Moment bis zum nächsten Ping.')}
  return listPings(db,room,s,seat,now);
}
