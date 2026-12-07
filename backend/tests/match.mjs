import {isParty,teamMode,sharedMode} from '../../docs/party-modes.js';
import assert from 'node:assert/strict';
import {handleArena} from '../lib/arena.js';
import {testDatabase} from '../lib/local-db.mjs';
import {MULTI_MODES,multiMoves} from '../../docs/multiplayer-rules.js';
import {EXTRA_MODES,extraLegal,extraPieces,extraSeat} from '../../docs/extra-rules.js';
import {Chess} from '../../docs/game.js';
import {materialState,premoveIdentity,premoveLegal,standardPlan,multiPlan,extraPlan} from '../../docs/match-tools.js';
import {PremoveQueue} from '../../docs/premove.js';
const DB=testDatabase();let now=1000000000;const modes=['classic','powers','chaos','draft','fog',...Object.keys(MULTI_MODES),...Object.keys(EXTRA_MODES)],token=()=>crypto.randomUUID().replaceAll('-','').repeat(2);
async function call(path,{body,seat,expected=200}={}){const response=await handleArena(new Request('https://arena.test/api'+path,{method:body?'POST':'GET',headers:{Origin:'http://127.0.0.1:4175','CF-Connecting-IP':body?.token||'test',...(seat?{'X-Arena-Token':seat}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),{DB},{now});const data=await response.json();assert.equal(response.status,expected,JSON.stringify(data));return data}
const get=(g,id)=>call('/rooms/'+g.room,{seat:g.keys[id]});
const command=(g,id,action,state,expected=200,extra={})=>call(`/rooms/${g.room}/actions`,{seat:g.keys[id],body:{id:crypto.randomUUID(),revision:state.revision,round:state.round||1,action,...extra},expected});
async function create(mode){const ids=MULTI_MODES[mode]?Array.from({length:MULTI_MODES[mode].count},(_,i)=>'p'+i):EXTRA_MODES[mode]?Array.from({length:EXTRA_MODES[mode].count},(_,i)=>'p'+i):['w','b'],keys=Object.fromEntries(ids.map(id=>[id,token()]));let state=await call('/rooms',{expected:201,body:{name:ids[0],token:keys[ids[0]],mode,duration:300,geometry:'hex-v1',powersVersion:2}});const g={room:state.room,keys,ids,mode};for(const id of ids.slice(1))state=await call(`/rooms/${g.room}/join`,{body:{name:id,token:keys[id],seat:id}});if(mode==='draft')for(const id of ids)state=await command(g,id,{type:'draft',army:['r','n','b','q','b','n','r']},state);g.state=state;return g}
function firstMove(s,id){if(s.multi){for(const[from,p]of Object.entries(s.multi.board))if(p.owner===id){const to=multiMoves(s,from)[0];if(to)return {type:'move',from,to}}}if(s.extra)return extraLegal(s,id,now)[0];return {type:'move',from:'e2',to:'e4',promotion:'q'}}
async function finish(g){let s=await get(g,g.ids[0]);const resign=teamMode(g.mode)?(sharedMode(g.mode)||g.mode==='linkedkings'?['p1']:['p1','p3']):isParty(g.mode)?['p1','p2','p3']:g.mode==='three'?['p1','p2']:g.mode==='four'?['p1','p2','p3']:g.mode==='juggernaut'?['p0']:[g.ids[1]];for(const id of resign)s=await command(g,id,{type:'resign'},s);assert.equal(s.phase,'finished');return s}
for(const mode of modes){
 const g=await create(mode),[host,guest]=g.ids;let s=await get(g,host);
 await command(g,host,{type:'rematch'},s,409);
 s=await command(g,host,firstMove(s,host),s);assert.ok(s.plies>0);now+=2000;s=await finish(g);const oldRevision=s.revision;
 s=await command(g,host,{type:'rematch'},s);assert.deepEqual(s.rematch.votes,[host]);assert.equal(s.phase,'finished');
 s=await command(g,host,{type:'rematch'},s);assert.equal(s.rematch.votes.length,1,'One vote per player');
 s=await command(g,host,{type:'cancel-rematch'},s);assert.equal(s.rematch.votes.length,0);
 s=await command(g,host,{type:'rematch'},s);let finalBody;
 for(const id of g.ids.slice(1)){finalBody={id:crypto.randomUUID(),revision:oldRevision,round:1,action:{type:'rematch'}};s=await call(`/rooms/${g.room}/actions`,{seat:g.keys[id],body:finalBody})}
 assert.equal(s.round,2);assert.equal(s.phase,mode==='draft'?'drafting':'playing');assert.equal(s.plies,0);assert.equal(s.actions.length,0);assert.equal(s.ended,null);assert.equal(s.rematch,null);assert.ok(s.revision>oldRevision);assert.equal(JSON.stringify(s).includes('seatHashes'),false);assert.equal(JSON.stringify(s).includes(g.keys[host]),false);
 const finalId=g.ids.at(-1),duplicate=await call(`/rooms/${g.room}/actions`,{seat:g.keys[finalId],body:finalBody});assert.equal(duplicate.revision,s.revision);assert.equal(duplicate.you,s.you,'Idempotent final vote returns the new seat');
 for(const id of g.ids){const view=await get(g,id),mapped=mode==='tandem'?'p'+(3-Number(id[1])):g.ids.length===2?(id==='w'?'b':id==='b'?'w':id==='p0'?'p1':'p0'):'p'+((Number(id[1])+1)%g.ids.length);assert.equal(view.you,mapped);assert.equal(view.players[view.you],id);assert.equal(view.clocks[view.you],mode==='juggernaut'&&mapped==='p0'?900:300);assert.equal((await call(`/rooms/${g.room}/join`,{body:{name:'Reconnect',token:g.keys[id],seat:id}})).you,mapped);await command(g,id,{type:'resign'},view,409,{round:1});await command(g,id,{type:'resign'},view,409,{round:undefined});if(mode==='fog'){assert.equal(view.fen,undefined);assert.equal(materialState(view).hidden.has(view.you==='w'?'b':'w'),true)}if(mode==='tandem')assert.equal(Object.values(view.extra.pockets[view.you]).reduce((a,b)=>a+b),0);if(mode==='powers')assert.equal(view.abilities[view.you].energy,3)}
 if(mode==='draft'){s=await get(g,host);assert.equal(s.draft.own,null);now+=30000;assert.equal((await get(g,host)).clocks.b,300);for(const id of g.ids)s=await command(g,id,{type:'draft',army:['r','n','b','q','b','n','r']},s)}
 const next=await get(g,guest),starter=Object.keys(g.keys).find(id=>s.players[s.turn]===id);if(!s.extra||mode!=='tandem')await command(g,starter,firstMove(await get(g,starter),next.turn),next);
}
// Poll-driven client premoves execute once using the same API as normal moves.
globalThis.location={hostname:'127.0.0.1'};globalThis.document=new EventTarget();globalThis.localStorage={setItem(){}};let sends=0;
globalThis.fetch=async(url,options={})=>{if(options.method==='POST')sends++;return handleArena(new Request(url,{...options,headers:{...options.headers,Origin:'http://127.0.0.1:4175'}}),{DB},{now})};
const {OnlineRoom}=await import('../../docs/online.js');
for(const mode of modes){
 const g=await create(mode),waiting=g.ids[1],s=await get(g,waiting),errors=[];const room=new OnlineRoom({room:g.room,token:g.keys[waiting]},{onState(){},onConnection(){},onError:e=>errors.push(e)});room.accept(s,0);
 if(mode==='realtime'){assert.equal(room.canQueue,false);room.stop();continue}
 let action;if(s.multi){for(const[from,p]of Object.entries(s.multi.board))if(p.owner===waiting&&multiMoves(s,from).length){action={type:'move',from,to:multiMoves(s,from)[0]};break}}else action={type:'move',from:'e7',to:'e5',promotion:'q',...(s.extra?{board:'A'}:{})};
 assert.equal(room.queuePremove(action),true,mode);assert.ok(room.premove);room.accept(s,0);assert.ok(room.premove,'Repeated polling keeps the queue');
 const active=await get(g,g.ids[0]);await command(g,g.ids[0],firstMove(active,g.ids[0]),active);const turn=await get(g,waiting),before=sends;room.accept(turn,0);while(room.busy)await new Promise(r=>setTimeout(r,1));assert.equal(sends,before+1,mode+' sends once');assert.equal(room.premove,null);assert.equal(errors.length,0,mode+': '+errors);const after=await get(g,waiting);assert.equal(after.plies,2);room.accept(after,0);assert.equal(sends,before+1);room.stop();
}
// Material values, privacy and unusual geometry.
const chess=new Chess();assert.deepEqual(materialState({mode:'classic',fen:chess.fen()}).totals,{w:39,b:39});chess.move('e4');chess.move('d5');chess.move('exd5');const material=materialState({mode:'classic',fen:chess.fen()});assert.equal(material.totals.b,38);assert.equal(material.advantages.w,1);
const fog=materialState({mode:'fog',phase:'playing',you:'w',fog:{pieces:{e1:{color:'w',type:'k'},e2:{color:'w',type:'p'},e5:{color:'b',type:'q'}}}});assert.deepEqual(fog.totals,{w:1});assert.equal(fog.hidden.has('b'),true);assert.deepEqual(fog.advantages,{});
for(const mode of ['teams','tandem']){const g=await create(mode),s=await get(g,g.ids[0]),m=materialState(s);assert.equal(m.advantages.p0,0);if(mode==='tandem'){s.extra.pockets.p3.n=1;assert.equal(materialState(s).advantages.p0,3);assert.equal(materialState(s).totals.p3,42)}}
assert.ok(standardPlan('e7',{color:'b',type:'p'}).includes('d6'));const hex=await get(await create('three'),'p0');assert.ok(multiPlan(hex,'-7,6').includes('-7,4'));
const q=new PremoveQueue(),state={mode:'classic',phase:'playing',round:1};q.set(state,{type:'move',from:'e2',to:'e4'},'w:p',false);assert.deepEqual(q.reconcile(state,{identity:'w:p',active:true,legal:false}),{cleared:true,invalid:true});assert.equal(q.value,null);q.set(state,{type:'move',from:'e2',to:'e4'},'w:p',false);assert.equal(q.reconcile(state,{identity:null,active:false,legal:false}).invalid,true);q.set(state,{type:'move',from:'e2',to:'e4'},'w:p',false);assert.equal(q.reconcile({...state,round:2},{identity:'w:p',active:true,legal:true}).action,undefined);q.set(state,{type:'move',from:'e2',to:'e4'},'w:p',false);q.clear();assert.equal(q.reconcile(state,{identity:'w:p',active:true,legal:true}).action,undefined);
// Simultaneous votes must survive the optimistic revision retry.
const race=await create('classic');await finish(race);const finished=await get(race,'w');await Promise.all(race.ids.map(id=>command(race,id,{type:'rematch'},finished)));assert.equal((await get(race,'w')).round,2);
DB.close();console.log('PASS: rematches and role rotation in all 27 modes, consent/cancel/retries/races/reconnect, full resets, stale-round rejection, all turn-based client premoves, material/team values and fog privacy.');
