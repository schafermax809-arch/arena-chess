import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {handleArena} from '../lib/arena.js';
export function testDatabase(file=':memory:'){
  const sqlite=new DatabaseSync(file);sqlite.exec('CREATE TABLE IF NOT EXISTS arena_rooms(id TEXT PRIMARY KEY,host_hash TEXT NOT NULL UNIQUE,guest_hash TEXT,state TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 0,expires_at INTEGER NOT NULL,seen_w INTEGER NOT NULL DEFAULT 0,seen_b INTEGER NOT NULL DEFAULT 0); CREATE TABLE IF NOT EXISTS arena_limits(key TEXT PRIMARY KEY,n INTEGER NOT NULL,expires_at INTEGER NOT NULL);');
  return {prepare(sql){let values=[];return {bind(...v){values=v;return this},async first(){return sqlite.prepare(sql).get(...values)||null},async run(){return {meta:{changes:Number(sqlite.prepare(sql).run(...values).changes)}}}}},async batch(statements){const results=[];for(const s of statements)results.push(await s.run());return results},close(){sqlite.close()}};
}
const db=testDatabase(),env={DB:db},origin='https://schafermax809-arch.github.io';let now=1000000000;
const token=()=>Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex');
async function call(path,{method='GET',body,seat,originValue=origin}={}){const response=await handleArena(new Request('https://server.example/api'+path,{method,headers:{Origin:originValue,...(seat?{'X-Arena-Token':seat}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),env,{now});return {status:response.status,data:response.status===204?null:await response.json(),headers:response.headers}}
const host=token(),guest=token();
const created=await call('/rooms',{method:'POST',body:{token:host,name:'Alice',mode:'powers',duration:300}});assert.equal(created.status,201);const room=created.data.room;assert.equal(created.data.phase,'waiting');assert.equal(created.data.you,'w');assert.equal(JSON.stringify(created.data).includes('host_hash'),false);assert.equal(JSON.stringify(created.data).includes(host),false);
assert.equal((await call('/rooms',{method:'POST',body:{token:host,name:'Alice',mode:'powers',duration:300}})).data.room,room,'Create retries return the same room');
now+=60000;assert.equal((await call('/rooms/'+room,{seat:host})).data.clocks.w,300,'Waiting rooms do not run the clock');
const joined=await call('/rooms/'+room+'/join',{method:'POST',body:{token:guest,name:'Bob'}});assert.equal(joined.data.phase,'playing');assert.equal(joined.data.you,'b');assert.equal(joined.data.players.w,'Alice');assert.equal(joined.data.players.b,'Bob');
assert.equal((await call('/rooms/'+room+'/join',{method:'POST',body:{token:token(),name:'Third'}})).status,409,'Third player is rejected');
assert.equal((await call('/rooms/'+room,{seat:token()})).status,403,'Wrong player token is rejected');
assert.equal((await call('/rooms/'+room)).data.fen,undefined,'Public metadata does not expose a game state');
assert.equal((await call('/rooms/'+room,{originValue:'https://evil.example'})).status,403);
assert.equal((await call('/rooms/'+room,{method:'OPTIONS'})).headers.get('Access-Control-Allow-Origin'),origin);
let state=(await call('/rooms/'+room,{seat:host})).data;
const command=(seat,action,version=state.revision,id=crypto.randomUUID())=>call('/rooms/'+room+'/actions',{method:'POST',seat,body:{revision:version,id,action}});
now+=5000;const teleportId=crypto.randomUUID(),teleport=await command(host,{type:'teleport',from:'g1',to:'e4'},state.revision,teleportId);assert.equal(teleport.status,200);state=teleport.data;assert.equal(state.turn,'b');assert.equal(state.abilities.w.energy,1);assert.equal(state.clocks.w,295);
const replay=await command(host,{type:'teleport',from:'g1',to:'e4'},joined.data.revision,teleportId);assert.equal(replay.status,200);assert.equal(replay.data.revision,state.revision,'Duplicate command does not create another turn');
assert.equal((await command(host,{type:'move',from:'e2',to:'e4'})).status,409,'Only the active side can move');
const black=await command(guest,{type:'move',from:'e7',to:'e5'});assert.equal(black.status,200);state=black.data;
assert.equal((await command(host,{type:'move',from:'e2',to:'e5'})).status,400,'Illegal move is rejected');
const swapped=await command(host,{type:'swap',from:'a1',to:'b1'});assert.equal(swapped.status,200);state=swapped.data;assert.equal(state.abilities.w.energy,0);
const resumed=(await call('/rooms/'+room,{seat:host})).data;assert.equal(resumed.fen,state.fen);assert.equal(resumed.you,'w','A reload preserves the seat and canonical state');
now+=310000;assert.equal((await call('/rooms/'+room,{seat:guest})).data.phase,'finished','Server clock expires without further moves');
const h2=token(),g2=token();const created2=await call('/rooms',{method:'POST',body:{token:h2,name:'A',mode:'classic',duration:300}}),r2=created2.data.room;const joined2=await call('/rooms/'+r2+'/join',{method:'POST',body:{token:g2,name:'B'}});
const race=await Promise.all(['e','d'].map(file=>call('/rooms/'+r2+'/actions',{method:'POST',seat:h2,body:{id:crypto.randomUUID(),revision:joined2.data.revision,action:{type:'move',from:file+'2',to:file+'4'}}})));assert.deepEqual(race.map(r=>r.status).sort(),[200,409],'Concurrent different commands commit exactly one move');
const h3=token(),g3=token();const c3=await call('/rooms',{method:'POST',body:{token:h3,name:'C',mode:'chaos',duration:300}}),r3=c3.data.room;const j3=await call('/rooms/'+r3+'/join',{method:'POST',body:{token:g3,name:'D'}});const portal=await call('/rooms/'+r3+'/actions',{method:'POST',seat:h3,body:{id:crypto.randomUUID(),revision:j3.data.revision,action:{type:'move',from:'d2',to:'d4'}}});assert.equal(portal.data.lastEvent.exit,'f6');
now+=86400001;assert.equal((await call('/rooms/'+r3)).status,410,'Expired invitations cannot be joined');
db.close();console.log('PASS: room creation/join, seat privacy, idempotency, turns, legal moves, abilities, clock expiry, concurrency, reconnect, portals and CORS.');
