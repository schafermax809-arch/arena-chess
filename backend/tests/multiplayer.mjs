import {isParty} from '../../docs/party-modes.js';
import assert from 'node:assert/strict';
import {handleArena} from '../lib/arena.js';
import {testDatabase} from '../lib/local-db.mjs';
import {MULTI_MODES,initialMulti,multiMoves,applyMulti,settleMulti,validCell} from '../../docs/multiplayer-rules.js';
const db=testDatabase(),env={DB:db},origin='https://schafermax809-arch.github.io';let now=1000000000;
const token=()=>Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex');
async function call(path,{body,seat,expected=200}={}){const response=await handleArena(new Request('https://arena.example/api'+path,{method:body?'POST':'GET',headers:{Origin:origin,...(body?{'Content-Type':'application/json'}:{}),...(seat?{'X-Arena-Token':seat}:{})},...(body?{body:JSON.stringify(body)}:{})}),env,{now});const data=await response.json();assert.equal(response.status,expected,`${path}: ${JSON.stringify(data)}`);return data}
const openings={p0:['3,12','3,10'],p1:['1,3','3,3'],p2:['10,1','10,3'],p3:['12,10','10,10']};
for(const mode of Object.keys(MULTI_MODES).filter(mode=>!isParty(mode))){
  const keys=Array.from({length:MULTI_MODES[mode].count},token),host=keys[0];
  let state=await call('/rooms',{body:{name:'Host',mode,duration:300,token:host,geometry:'hex-v1'},expected:201});const room=state.room;
  assert.equal(state.you,'p0');assert.equal(state.phase,'waiting');assert.equal(state.multi.board[mode==='three'?'-3,7':'7,13'].type,'k');
  const firstFrom=mode==='three'?'-7,6':'3,12',firstTo=mode==='three'?'-7,4':'3,10';
  assert.equal(JSON.stringify(state).includes('seatHashes'),false);assert.equal(JSON.stringify(state).includes(host),false);
  const retried=await call('/rooms',{body:{name:'Host',mode,duration:300,token:host}});assert.equal(retried.room,room);assert.equal(retried.you,'p0');
  assert.equal((await call(`/rooms/${room}`)).availableSeats.length,keys.length-1);
  await call(`/rooms/${room}/actions`,{seat:host,body:{id:crypto.randomUUID(),revision:state.revision,action:{type:'move',from:'3,12',to:'3,10'}},expected:409});
  for(let i=1;i<keys.length;i++){now+=1000;state=await call(`/rooms/${room}/join`,{body:{name:`Player ${i}`,token:keys[i],seat:`p${i}`}});assert.equal(state.you,`p${i}`);assert.equal(state.phase,i===keys.length-1?'playing':'waiting');assert.equal(state.clocks.p1,300)}
  assert.equal(state.turn,'p0');assert.equal((await call(`/rooms/${room}`)).full,true);
  await call(`/rooms/${room}/join`,{body:{name:'Extra',token:token()},expected:409});
  assert.equal((await call(`/rooms/${room}/join`,{body:{name:'Again',token:keys[1]}})).you,'p1');
  await call(`/rooms/${room}`,{seat:token(),expected:403});
  await call(`/rooms/${room}/actions`,{seat:keys[1],body:{id:crypto.randomUUID(),revision:state.revision,action:{type:'move',from:'1,3',to:'3,3'}},expected:409});
  const command={id:crypto.randomUUID(),revision:state.revision,action:{type:'move',from:firstFrom,to:firstTo}};
  state=await call(`/rooms/${room}/actions`,{seat:host,body:command});assert.equal(state.turn,'p1');
  assert.equal((await call(`/rooms/${room}/actions`,{seat:host,body:command})).revision,state.revision);
  assert.equal((await call(`/rooms/${room}`,{seat:keys[1]})).multi.board[firstTo].owner,'p0');
  const [from,to]=mode==='three'?['1,-7','3,-7']:openings.p1;state=await call(`/rooms/${room}/actions`,{seat:keys[1],body:{id:crypto.randomUUID(),revision:state.revision,action:{type:'move',from,to}}});
  assert.equal(state.turn,mode==='juggernaut'?'p0':'p2');
  assert.equal((await call(`/rooms/${room}`,{seat:host})).you,'p0');
  // An eliminated player remains an authenticated spectator and cannot take another turn.
  state=await call(`/rooms/${room}/actions`,{seat:keys[1],body:{id:crypto.randomUUID(),revision:state.revision,action:{type:'resign'}}});
  assert.equal(state.multi.alive.p1,false);assert.equal(Object.values(state.multi.board).some(p=>p.owner==='p1'),false);
  await call(`/rooms/${room}/actions`,{seat:keys[1],body:{id:crypto.randomUUID(),revision:state.revision,action:{type:'resign'}},expected:403});
  assert.equal((await call(`/rooms/${room}`,{seat:keys[1]})).multi.alive.p1,false);
}
// Seat assignment is atomic even when two people request the same place at once.
const keys=[token(),token(),token()],newRoom=await call('/rooms',{body:{name:'Race',mode:'four',duration:300,token:keys[0]},expected:201});
const results=await Promise.all(keys.slice(1).map(async key=>{const r=await handleArena(new Request(`https://arena.example/api/rooms/${newRoom.room}/join`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({name:'Race guest',token:key,seat:'p2'})}),env,{now});return r.status}));assert.deepEqual(results.sort(),[200,409]);
assert.equal((await call(`/rooms/${newRoom.room}`)).availableSeats.length,2);
const play=mode=>{const s=initialMulti(mode,300,'Boss');s.phase='playing';s.turnStartedAt=now;for(const seat of Object.keys(s.players))s.players[seat]=seat;return s};
let s=play('teams');s.multi.board={'3,3':{owner:'p0',type:'r'},'3,5':{owner:'p2',type:'n'},'3,6':{owner:'p1',type:'k'},'8,8':{owner:'p3',type:'k'}};assert.equal(multiMoves(s,'3,3').includes('3,5'),false);assert.equal(multiMoves(s,'3,3').includes('3,6'),false,'Allies block sliding pieces');
delete s.multi.board['3,5'];applyMulti(s,'p0',{type:'move',from:'3,3',to:'3,6'},crypto.randomUUID(),now);assert.equal(s.multi.alive.p1,false);assert.equal(s.phase,'playing','A team can continue with one king');
s.turn='p0';s.multi.board['8,6']={owner:'p0',type:'r'};applyMulti(s,'p0',{type:'move',from:'8,6',to:'8,8'},crypto.randomUUID(),now);assert.equal(s.winner,'team0');
s=play('four');s.multi.board={'3,3':{owner:'p0',type:'p'},'3,1':{owner:'p0',type:'r'},'3,0':{owner:'p1',type:'k'},'8,8':{owner:'p2',type:'k'},'10,10':{owner:'p3',type:'k'}};applyMulti(s,'p0',{type:'move',from:'3,1',to:'3,0'},crypto.randomUUID(),now);assert.equal(s.multi.alive.p1,false);assert.equal(s.turn,'p2','Eliminated seats are skipped');
s=play('four');s.multi.board={'3,1':{owner:'p0',type:'p'},'8,8':{owner:'p1',type:'k'},'9,9':{owner:'p2',type:'k'},'10,10':{owner:'p3',type:'k'}};applyMulti(s,'p0',{type:'move',from:'3,1',to:'3,0'},crypto.randomUUID(),now);assert.equal(s.multi.board['3,0'].type,'q','Pawns promote at the far edge');
assert.equal(validCell('three',11,5),false);assert.equal(validCell('four',11,5),true);
s=play('juggernaut');assert.equal(s.clocks.p0,900);assert.equal(multiMoves(s,'6,13').includes('5,11'),true,'Boss queens can jump like knights');
applyMulti(s,'p1',{type:'resign'},crypto.randomUUID(),now);applyMulti(s,'p0',{type:'move',from:'3,12',to:'3,10'},crypto.randomUUID(),now);assert.equal(s.turn,'p2','Eliminated raiders do not grant an extra consecutive boss turn');
s=play('juggernaut');
s.multi.board={'3,3':{owner:'p0',type:'k'},'3,5':{owner:'p1',type:'r'},'8,8':{owner:'p2',type:'k'},'9,9':{owner:'p3',type:'k'}};
for(let hit=1;hit<=3;hit++){s.turn='p1';s.multi.cursor=1;applyMulti(s,'p1',{type:'move',from:'3,5',to:'3,3'},crypto.randomUUID(),now);if(hit<3){assert.equal(s.multi.hp,3-hit);assert.equal(s.multi.board['3,5'].owner,'p1');assert.equal(s.turn,'p0')}}assert.equal(s.phase,'finished');assert.equal(s.winner,'raiders');
s=play('three');s.clocks.p0=1;assert.equal(settleMulti(s,now+1500),true);assert.equal(s.multi.alive.p0,false);assert.equal(s.turn,'p1');assert.equal(s.clocks.p1,299.5);assert.equal(s.phase,'playing');
settleMulti(s,now+301500);assert.equal(s.phase,'finished');assert.equal(s.winner,'p2');
const legacyRoom=await call('/rooms',{body:{name:'Legacy client',mode:'three',duration:300,token:token()},expected:201});assert.equal(legacyRoom.multi.geometry,undefined);assert.equal(legacyRoom.multi.board['7,13'].type,'k','Already-open clients retain the compatible cross-board protocol');
db.close();console.log('PASS: all multiplayer lobbies, seat races/privacy, turn orders, retry/reconnect, teams, king elimination, promotion, boss powers/shields, authoritative timeouts and legacy-client negotiation.');
