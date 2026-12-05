import assert from 'node:assert/strict';
import {handleArena} from '../lib/arena.js';
import {testDatabase} from '../lib/local-db.mjs';
import {Chess,powerPosition} from '../../docs/game.js';
import {freshPowerSide,rechargePower} from '../../docs/abilities.js';
import {FogBoard} from '../../docs/duel-views.js';
const DB=testDatabase(),origin='http://127.0.0.1:4175';let now=1000000000;
const token=()=>Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('hex');
async function call(path,{method='GET',seat,body}={}){const response=await handleArena(new Request('https://arena.test/api'+path,{method,headers:{Origin:origin,...(seat?{'X-Arena-Token':seat}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),{DB},{now});return {status:response.status,data:await response.json()}}
async function room(mode){const w=token(),b=token(),made=await call('/rooms',{method:'POST',body:{token:w,name:'White',mode,duration:300,powersVersion:2}});assert.equal(made.status,201);const id=made.data.room;let state=made.data;return {id,w,b,get state(){return state},async get(seat=w){const r=await call('/rooms/'+id,{seat});assert.equal(r.status,200);state=r.data;return state},async join(){const r=await call('/rooms/'+id+'/join',{method:'POST',body:{token:b,name:'Black'}});assert.equal(r.status,200);state=r.data;return state},async action(seat,action,{revision=state.revision,key=crypto.randomUUID()}={}){const r=await call('/rooms/'+id+'/actions',{method:'POST',seat,body:{revision,id:key,action}});if(r.status===200)state=r.data;return r}}}

const draft=await room('draft');assert.equal(draft.state.fen,undefined);
assert.equal((await draft.action(draft.w,{type:'draft',army:['q','q','q','q','q','q','q']})).status,400);
assert.equal((await draft.action(draft.w,{type:'draft',army:['__proto__','n','n','n','n','n','n']})).status,400);
const army=['r','n','b','q','b','n','r'],other=['q','n','n','n','n','n','n'];
await draft.action(draft.w,{type:'draft',army});now+=60000;
assert.equal((await draft.get()).clocks.w,300);assert.equal(draft.state.phase,'waiting');
await draft.join();assert.equal(draft.state.phase,'drafting');assert.equal(draft.state.draft.own,null);assert.equal(draft.state.draft.ready.w,true);assert.equal(JSON.stringify(draft.state).includes(JSON.stringify(army)),false,'Opponent army stays private');
now+=60000;assert.equal((await draft.get(draft.b)).clocks.w,300,'Drafting does not consume playing time');
assert.equal((await draft.action(draft.b,{type:'move',from:'e7',to:'e5'})).status,409);
await draft.action(draft.b,{type:'draft',army:other});assert.equal(draft.state.phase,'playing');assert.equal(draft.state.clocks.w,300);
assert.equal(new Chess(draft.state.fen).get('a8').type,'q');assert.equal(draft.state.fen.split(' ')[2],'-');
assert.deepEqual((await draft.get(draft.w)).draft.own,army,'Locked army survives reconnect');
assert.equal((await draft.action(draft.w,{type:'draft',army:other})).status,409);
assert.equal((await draft.action(draft.w,{type:'move',from:'e2',to:'e4'})).status,200);
const simultaneous=await room('draft');await simultaneous.join();const rev=simultaneous.state.revision;
const picks=await Promise.all([simultaneous.action(simultaneous.w,{type:'draft',army},{revision:rev}),simultaneous.action(simultaneous.b,{type:'draft',army:other},{revision:rev})]);
assert.deepEqual(picks.map(r=>r.status).sort(),[200,409]);await simultaneous.get();const loser=picks[0].status===409?simultaneous.w:simultaneous.b;assert.equal((await simultaneous.action(loser,{type:'draft',army:loser===simultaneous.w?army:other})).data.phase,'playing');

const fog=await room('fog');assert.equal(fog.state.fen,undefined);assert.equal(fog.state.fog.pieces.e8,undefined);assert.equal(fog.state.fog.pieces.e1.type,'k');
await fog.join();assert.equal(fog.state.fog.pieces.e1,undefined);assert.equal(fog.state.fog.pieces.e8.type,'k');assert.equal(fog.state.fog.legalMoves.length,0);
let white=await fog.get(fog.w);assert.equal(white.fog.legalMoves.length,20);assert.equal(white.fen,undefined);assert.deepEqual(white.actions,[]);
const fogView=new FogBoard(white);assert.equal(fogView.get('e8'),undefined);assert.equal(fogView.board().flat().filter(Boolean).length,16);assert.equal(fogView.moves({verbose:true}).length,20);assert.equal(fogView.turn(),'w');
const scanId=crypto.randomUUID(),scanRevision=white.revision;assert.equal((await fog.action(fog.w,{type:'scan',to:'e8'},{key:scanId})).status,200);assert.equal(fog.state.turn,'w');assert.equal(fog.state.plies,0);assert.equal(fog.state.fog.pieces.e8.type,'k');
assert.equal((await fog.action(fog.w,{type:'scan',to:'e8'},{key:scanId,revision:scanRevision})).data.revision,fog.state.revision,'Scan retry is idempotent');
const enemy=await fog.get(fog.b);assert.equal(enemy.lastEvent,null);assert.deepEqual(enemy.fog.revealed,[]);assert.equal(enemy.fog.scoutAvailable,true);
assert.equal((await fog.action(fog.b,{type:'scan',to:'e1'})).status,409,'Opponent cannot scan out of turn');
await fog.get(fog.w);assert.equal(fog.state.fog.pieces.e8.type,'k','Scan survives refresh');
assert.equal((await fog.action(fog.w,{type:'scan',to:'a8'})).status,400,'A scan can only be used once');
await fog.action(fog.w,{type:'move',from:'e2',to:'e4'});assert.deepEqual(fog.state.fog.revealed,[]);assert.equal(fog.state.fog.pieces.e8,undefined,'Reveal expires on own move');
const black=await fog.get(fog.b);assert.equal(black.fen,undefined);assert.equal(black.captured,undefined);assert.deepEqual(black.actions,[]);assert.equal(black.lastEvent,null);assert.equal(black.fog.pieces.e4,undefined,'Hidden opponent move is not included');
await fog.action(fog.b,{type:'move',from:'e7',to:'e5'});await fog.get(fog.w);assert.equal(fog.state.fog.legalMoves.some(m=>m.from==='g1'&&m.to==='f3'),true);
await fog.action(fog.b,{type:'resign'});assert.equal(fog.state.phase,'finished');assert.equal(typeof fog.state.fen,'string','Finished games can be reviewed');

const powers=await room('powers');await powers.join();await powers.get(powers.w);
await powers.action(powers.w,{type:'teleport',from:'g1',to:'e4'});assert.equal(powers.state.abilities.w.energy,1);assert.equal(powers.state.abilities.w.cooldowns.teleport,3);
for(const [blackFrom,blackTo,from,to]of [['a7','a6','b1','c3'],['a6','a5','d2','d3'],['b7','b6','e2','e3']]){await powers.action(powers.b,{type:'move',from:blackFrom,to:blackTo});if(from==='b1')assert.equal((await powers.action(powers.w,{type:'teleport',from:'e4',to:'f6'})).status,400);assert.equal((await powers.action(powers.w,{type:'move',from,to})).status,200)}
assert.equal(powers.state.abilities.w.energy,2);assert.equal(powers.state.abilities.w.cooldowns.teleport,0);await powers.action(powers.b,{type:'move',from:'b6',to:'b5'});assert.equal((await powers.action(powers.w,{type:'teleport',from:'e4',to:'f6'})).status,200,'Teleport becomes reusable');
const advance=await room('powers');await advance.join();assert.equal((await advance.action(advance.w,{type:'advance',from:'e1',to:'e4'})).status,400);assert.equal((await advance.action(advance.w,{type:'advance',from:'e2',to:'f5'})).status,400);assert.equal((await advance.action(advance.w,{type:'advance',from:'e2',to:'e5'})).status,200);assert.equal(new Chess(advance.state.fen).get('e5').type,'p');assert.equal(advance.state.abilities.w.energy,2);
assert.equal(powerPosition(new Chess('4k3/8/8/8/4n3/8/4P3/4K3 w - - 0 1'),'advance','e2','e5'),null,'Advance cannot jump or capture');
const side=freshPowerSide();for(let i=0;i<10;i++)rechargePower(side);assert.equal(side.energy,3,'Energy never exceeds its cap');
DB.close();console.log('PASS: private online drafts, simultaneous locks, delayed clocks, fog secrecy/scans/reconnect, renewable powers, cooldowns and pawn advance.');
