import assert from 'node:assert/strict';
import {handleArena} from '../lib/arena.js';
import {testDatabase} from '../lib/local-db.mjs';
import {pingTeam,validPingSquare} from '../../docs/ping-rules.js';
import {directionalCell} from '../../docs/board-input.js';
import {multiMoves} from '../../docs/multiplayer-rules.js';
import {partyVision} from '../../docs/party-rules.js';
const DB=testDatabase();let now=1000000000,keys,room,state;
const token=()=>crypto.randomUUID().replaceAll('-','').repeat(2);
async function call(path,actor,body,status=200){const res=await handleArena(new Request('https://arena.test/api'+path,{method:body?'POST':'GET',headers:{Origin:'http://127.0.0.1:4175','CF-Connecting-IP':keys[actor]||keys[0],...(actor!==null?{'X-Arena-Token':keys[actor]}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),{DB},{now});const data=await res.json();assert.equal(res.status,status,JSON.stringify(data));return data}
const get=actor=>call('/rooms/'+room,actor);
async function create(mode){keys=Array.from({length:5},token);state=await call('/rooms',0,{token:keys[0],name:'Host',mode,duration:900},201);room=state.room;for(let i=1;i<Object.keys(state.players).length;i++)state=await call(`/rooms/${room}/join`,i,{token:keys[i],name:'Player '+i,seat:'p'+i});state=await get(0)}
const ping=(actor,body={},status=200)=>call(`/rooms/${room}/pings`,actor,{id:crypto.randomUUID(),round:state.round||1,kind:'attack',board:state.extra?'A':'main',to:state.extra?'e4':'6,6',...body},status);
const raw=()=>DB.prepare('SELECT * FROM arena_rooms WHERE id=?1').bind(room).first();
await create('teams');
const before=await raw(),revision=state.revision;
const id=crypto.randomUUID();let result=await ping(0,{id});assert.equal(result.pings.length,1);assert.equal(result.pings[0].seat,'p0');assert.equal((await get(2)).pings.length,1);assert.equal((await get(1)).pings.length,0);assert.equal((await get(3)).pings.length,0);assert.deepEqual(await raw(),before,'Pings do not change game state, turn, revision, clocks or recording');
assert.equal((await ping(0,{id})).pings.length,1,'Retry is idempotent');await ping(0,{},429);await ping(4,{},403);await ping(1,{id},409);
await ping(2,{round:99},409);await ping(2,{to:'0,0'},400);await ping(2,{to:'06,6'},400);await ping(2,{kind:'other'},400);await ping(2,{kind:'move',from:'6,6'},400);await ping(2,{board:'B'},400);
await ping(2,{kind:'move',from:'5,5',to:'6,6'});assert.equal((await get(0)).pings.length,2);
// A legal move using the revision from before the pings must still succeed.
const from=Object.keys(state.multi.board).find(at=>state.multi.board[at].owner==='p0'&&multiMoves(state,at).length),to=multiMoves(state,from)[0];state=await call(`/rooms/${room}/actions`,0,{id:crypto.randomUUID(),revision,round:state.round||1,action:{type:'move',from,to}});assert.equal(state.plies,1);
now+=8100;assert.equal((await get(2)).pings.length,0,'Expired pings vanish');
await create('tandem');await ping(0,{board:'B',kind:'move',from:'e7',to:'e5'});assert.equal((await get(3)).pings.length,1,'Bughouse p0 and p3 are partners');assert.equal((await get(2)).pings.length,0);await ping(3,{board:'C'},400);await ping(3,{to:'14,2'},400);
await create('juggernaut');await ping(0,{},403);await ping(1);assert.equal((await get(2)).pings.length,1);assert.equal((await get(3)).pings.length,1);assert.equal((await get(0)).pings.length,0);
for(const mode of ['four','three','classic','atomic','dominion','infection']){await create(mode);await ping(0,{},403)}
for(const mode of ['relay','spellbound','teamatomic','teamdraft','heist','fogteams','linkedkings']){
 await create(mode);if(state.phase==='drafting')continue;
 const s=JSON.parse((await raw()).state),visible=mode==='fogteams'?partyVision(s,'p0'):null,at=visible?[...visible][0]:'6,6';await ping(0,{to:at});assert.equal((await get(2)).pings.length,1,mode+' partner');assert.equal((await get(1)).pings.length,0,mode+' opponent');
 if(visible){const hidden=Object.keys(s.multi.board).find(at=>!visible.has(at));now+=800;await ping(0,{to:hidden},403)}
 if(['relay','spellbound'].includes(mode)){now+=800;await ping(0,{to:'0,7'},400)}
}
await create('teams');state=await call(`/rooms/${room}/actions`,0,{id:crypto.randomUUID(),revision:state.revision,round:1,action:{type:'resign'}});now+=800;await ping(0,{},409);
assert.equal(validPingSquare({mode:'teams',multi:{}},'main','14,6'),false);assert.equal(pingTeam({mode:'tandem',players:{p0:'a',p3:'b'}},'p0'),pingTeam({mode:'tandem',players:{p0:'a',p3:'b'}},'p3'));
const cells=[{id:'a',x:10,y:10},{id:'b',x:20,y:10},{id:'c',x:10,y:20},{id:'d',x:25,y:25}];assert.equal(directionalCell(cells,cells[0],'ArrowRight'),'b');assert.equal(directionalCell(cells,cells[0],'ArrowDown'),'c');assert.equal(directionalCell(cells,cells[0],'ArrowLeft'),undefined);
DB.close();console.log('Team pings: privacy, all team mappings, validation, fog, expiry, retry, cooldown and independent game state passed.');
