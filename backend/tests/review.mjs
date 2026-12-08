import assert from 'node:assert/strict';
import {handleArena} from '../lib/arena.js';
import {testDatabase} from '../lib/local-db.mjs';
import {chooseBotAction} from '../lib/bots.js';
import {MODE_NAMES,modeSize} from '../../docs/mode-names.js';
import {initialMulti} from '../../docs/multiplayer-rules.js';
import {extraActive} from '../../docs/extra-rules.js';
import {replayPosition,startRecording,appendRecording,publicRecording,replayAt,localRecording} from '../../docs/recording.js';
import {replayBoard} from '../../docs/replay-board.js';
import {INTRO_STEPS} from '../../docs/mode-intro.js';
const DB=testDatabase();let now=1000000000,room,state,keys;
const token=()=>crypto.randomUUID().replaceAll('-','').repeat(2);
assert.deepEqual(Object.keys(INTRO_STEPS).sort(),Object.keys(MODE_NAMES).sort(),'Every mode has an introduction');
async function call(path,actor,body,status=200){const res=await handleArena(new Request('https://arena.test/api'+path,{method:body?'POST':'GET',headers:{Origin:'http://127.0.0.1:4175','CF-Connecting-IP':keys[actor]||'review-test',...(actor!==null?{'X-Arena-Token':keys[actor]}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),{DB},{now});const data=await res.json();assert.equal(res.status,status,JSON.stringify(data));return data}
async function create(mode){keys=Array.from({length:5},token);state=await call('/rooms',0,{token:keys[0],name:'Host',mode,duration:900,lobby:true,powersVersion:2,geometry:'three-v1'},201);room=state.room;return state}
const get=actor=>call('/rooms/'+room,actor),raw=async()=>JSON.parse((await DB.prepare('SELECT * FROM arena_rooms WHERE id=?1').bind(room).first()).state);
const cmd=(actor,action,status=200,extra={})=>call('/rooms/'+room+'/actions',actor,{id:crypto.randomUUID(),revision:state.revision,round:state.round||1,action,...extra},status);
const join=(actor,seat)=>call('/rooms/'+room+'/join',actor,{token:keys[actor],name:'Player '+actor,seat});
// Every seat family supports taking a free seat and trading with a bot without losing credentials.
for(const mode of Object.keys(MODE_NAMES)){
 await create(mode);const ids=Object.keys(state.players),from=state.you,to=ids.at(-1);state=await cmd(0,{type:'choose-seat',seat:to});assert.equal(state.you,to);assert.equal(state.players[from],null);assert.equal((await get(0)).you,to);assert.equal((await call('/rooms/'+room,null)).host,'Host');
 state=await cmd(0,{type:'add-bot',seat:from,level:'hard'});const duplicate=crypto.randomUUID(),revision=state.revision;state=await cmd(0,{type:'choose-seat',seat:from},200,{id:duplicate});assert.equal(state.you,from);assert.equal(state.bots[to].level,'hard');assert.equal(state.players[from],'Host');assert.deepEqual(state.roomReady,[to]);assert.equal((await cmd(0,{type:'choose-seat',seat:from},200,{id:duplicate,revision})).you,from);
 assert.equal(JSON.stringify(state).includes(keys[0]),false);assert.equal(JSON.stringify(state).includes('seatHashes'),false);
}
await create('spellbound');state=await join(1,'p1');state=await join(2,'p2');state=await join(3,'p3');state=await get(0);state=await cmd(0,{type:'ready'});state=await cmd(0,{type:'choose-seat',seat:'p2'});const request=state.seatRequest.id;assert.equal(state.players.p0,'Host');assert.deepEqual(state.roomReady,[]);await cmd(0,{type:'reply-seat',requestId:request,accept:true},403);await cmd(1,{type:'reply-seat',requestId:request,accept:false},403);await cmd(0,{type:'ready'},409);await cmd(2,{type:'reply-seat',requestId:'old',accept:true},409);
state=await cmd(2,{type:'reply-seat',requestId:request,accept:false});assert.equal(state.seatRequest,null);state=await cmd(0,{type:'choose-seat',seat:'p2'});state=await cmd(2,{type:'reply-seat',requestId:state.seatRequest.id,accept:true});assert.equal(state.you,'p0');assert.equal((await get(0)).you,'p2');assert.equal((await get(2)).you,'p0');assert.equal(state.players.p2,'Host');assert.equal((await call('/rooms/'+room,null)).host,'Host');
state=await get(0);state=await cmd(0,{type:'choose-seat',seat:'p1'});state=await cmd(0,{type:'reply-seat',requestId:state.seatRequest.id,accept:false});assert.equal(state.seatRequest,null);
state=await cmd(0,{type:'choose-seat',seat:'p1'});state=await cmd(1,{type:'leave-room'});assert.equal(state.left,true);state=await get(0);assert.equal(state.seatRequest,null);
await create('teamdraft');state=await cmd(0,{type:'team-army',army:['-','n','b','q','b','n','r']});const armies=structuredClone(state.multi.armies);state=await cmd(0,{type:'choose-seat',seat:'p2'});assert.deepEqual(state.multi.armies,armies,'A drafted army belongs to its slot');
// Real actions across all modes record positions privately and publish only completed games.
for(const mode of Object.keys(MODE_NAMES)){
 await create(mode);const ids=Object.keys(state.players);for(let i=1;i<ids.length;i++)state=await join(i,ids[i]);for(let i=0;i<ids.length;i++)state=await cmd(i,{type:'ready'});
 if(mode==='draft')for(let i=0;i<2;i++)state=await cmd(i,{type:'draft',army:['r','n','b','q','b','n','r']});
 await cmd(0,{type:'choose-seat',seat:ids.at(-1)},409);
 for(let ply=0;ply<4;ply++){const internal=await raw(),active=internal.extra?extraActive(internal):[internal.turn],seat=active[ply%active.length],actor=ids.indexOf(seat);if(internal.phase!=='playing')break;const action=chooseBotAction(internal,seat,now,{random:()=>0});assert.ok(action);state=await cmd(actor,action);assert.equal(state.replay,undefined,mode+' recording must stay private');assert.equal(JSON.stringify(state).includes('"recording"'),false);now+=20}
 for(let i=0;i<ids.length&&state.phase!=='finished';i++){const internal=await raw();if(internal.multi&&!internal.multi.alive[ids[i]])continue;state=await cmd(i,{type:'resign'})}
 state=await get(0);assert.equal(state.phase,'finished');assert.ok(state.replay,mode+' should have a replay');assert.ok(state.replay.frames.length>=2);const internal=await raw(),final=replayAt(state.replay,state.replay.frames.length);assert.deepEqual(final,replayPosition(internal),mode+' final replay position');
 const first=replayAt(state.replay,0),view=replayBoard(first,Object.keys(first.boards)[0]);assert.ok(view.html.includes('data-replay-square'),mode+' replay board');assert.equal(JSON.stringify(state.replay).includes('seatHashes'),false);assert.equal(JSON.stringify(state.replay).includes('"missions":'),false);assert.equal((await call('/rooms/'+room,null)).replay,undefined);
 for(let i=0;i<ids.length;i++)state=await cmd(i,{type:'rematch'});assert.equal(state.replay,undefined);assert.equal(state.plies,0);assert.equal((await raw()).recording,undefined,'A rematch starts a new recording');
}
// Diff storage keeps long multi-player games well below a full-snapshot journal.
const long=initialMulti('four',900,'Long');long.phase='playing';startRecording(long);const original=structuredClone(long.multi.board['4,13']);delete long.multi.board['4,13'];long.multi.board['5,11']=original;for(let i=0;i<1200;i++){const from=i%2?'4,13':'5,11',to=i%2?'5,11':'4,13';long.multi.board[to]=long.multi.board[from];delete long.multi.board[from];long.plies++;long.lastEvent={type:'move',from,to,id:String(i)};appendRecording(long)}long.phase='finished';appendRecording(long);const archive=publicRecording(long);assert.ok(JSON.stringify(archive).length<500000);assert.deepEqual(replayAt(archive,archive.frames.length).boards.main,long.multi.board);
const local=localRecording([{fen:'4k3/8/8/8/8/8/4P3/4K3 w - - 0 1',plies:0,turn:'w'},{fen:'4k3/8/8/8/4P3/8/8/4K3 b - - 0 1',plies:1,turn:'b',phase:'finished',lastEvent:{type:'move',from:'e2',to:'e4'}}],'classic');assert.ok(replayAt(local,1).boards.main.e4);assert.equal(replayAt(local,0).boards.main.e4,undefined);
DB.close();console.log('PASS: consent-based human seat swaps, direct bot/free moves, all 27 seat families, stable credentials/host, readiness, drafts, private compact recordings, exact replays in all modes, local history and rematch resets.');
