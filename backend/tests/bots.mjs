import assert from 'node:assert/strict';
import {handleArena,applyAction} from '../lib/arena.js';
import {testDatabase} from '../lib/local-db.mjs';
import {chooseBotAction,activeBotSeats} from '../lib/bots.js';
import {applyMulti,initialMulti} from '../../docs/multiplayer-rules.js';
import {applyExtra,initialExtra,extraActive} from '../../docs/extra-rules.js';
import {MODE_NAMES} from '../../docs/mode-names.js';
import {validArmy,freshPowers} from '../../docs/abilities.js';
import {Chess,visibleSquares} from '../../docs/game.js';
const DB=testDatabase();let now=1000000000,room,state,token=crypto.randomUUID().replaceAll('-','').repeat(2);const timings={};
async function call(path,body,expected=200,key=token){const res=await handleArena(new Request('https://arena.test/api'+path,{method:body?'POST':'GET',headers:{Origin:'http://127.0.0.1:4175','CF-Connecting-IP':'bots-tests',...(key?{'X-Arena-Token':key}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),{DB},{now});const data=await res.json();assert.equal(res.status,expected,JSON.stringify(data));return data}
const get=()=>call('/rooms/'+room);
const cmd=(action,expected=200,extra={})=>call(`/rooms/${room}/actions`,{id:crypto.randomUUID(),revision:state.revision,round:state.round||1,action,...extra},expected);
const raw=async()=>JSON.parse((await DB.prepare('SELECT * FROM arena_rooms WHERE id=?1').bind(room).first()).state);
for(const mode of Object.keys(MODE_NAMES)){
  token=crypto.randomUUID().replaceAll('-','').repeat(2);
  state=await call('/rooms',{name:'Human',token,mode,duration:900,lobby:true,powersVersion:2,geometry:'three-v1'},201);room=state.room;
  await cmd({type:'add-bot',seat:state.you,level:'medium'},409);await cmd({type:'add-bot',seat:'invalid',level:'medium'},400);
  const slots=Object.keys(state.players).filter(id=>id!==state.you);
  for(const [i,seat] of slots.entries())state=await cmd({type:'add-bot',seat,level:['easy','medium','hard'][i%3]});
  assert.equal(Object.keys(state.bots).length,slots.length);assert.equal(JSON.stringify(state).includes('botTimers'),false);assert.equal(JSON.stringify(state).includes('seatHashes'),false);
  state=await cmd({type:'set-bot',seat:slots[0],level:'bad'},400).then(()=>state);
  state=await cmd({type:'set-bot',seat:slots[0],level:'hard'});assert.equal(state.bots[slots[0]].level,'hard');
  state=await cmd({type:'remove-bot',seat:slots[0]});assert.equal(state.players[slots[0]],null);state=await cmd({type:'add-bot',seat:slots[0],level:'medium'});
  state=await cmd({type:'ready',ready:true});assert.equal(state.phase,mode==='draft'?'drafting':'playing');
  if(mode==='draft'){const action=chooseBotAction(await raw(),slots[0],now);assert.ok(validArmy(action.army));state=await get();state=await get();assert.equal(state.draft.ready[slots[0]],true);state=await cmd({type:'draft',army:['r','n','b','q','b','n','r']});assert.equal(state.phase,'playing')}
  await cmd({type:'remove-bot',seat:slots[0]},409);
  const anonymousBefore=(await raw()).plies;now+=1500;await call('/rooms/'+room,undefined,200,null);assert.equal((await raw()).plies,anonymousBefore,'Anonymous requests cannot advance bots');
  for(let turn=0;turn<24&&state.phase==='playing';turn++){
    let internal=await raw();const you=state.you,active=internal.extra?extraActive(internal):[internal.turn];
    if(active.includes(you)&&(!internal.multi||internal.multi.alive[you])){internal.bots={...internal.bots,[you]:{level:'medium'}};const action=chooseBotAction(internal,you,now,{random:()=>.1});if(action)state=await cmd(action)}
    now+=1500;state=await get();
  }
  assert.ok(state.plies>=6||state.phase==='finished'&&state.plies>=2,mode+' bots must keep playing '+JSON.stringify({phase:state.phase,plies:state.plies,ended:state.ended,actions:state.actions}));
  const record=await raw();
  // All three difficulty levels produce actions accepted by the very same variant validator.
  for(const level of ['easy','medium','hard']){
    const s=record.phase==='playing'?structuredClone(record):record.extra?initialExtra(mode,900,'Bot'):record.multi?initialMulti(mode,900,'Bot',record.multi.geometry):duel(mode);s.phase='playing';s.bots||={};for(const id of Object.keys(s.players)){s.players[id]||='Player';s.bots[id]={level}}
    for(let ply=0;ply<8&&s.phase==='playing';ply++){
      const seat=(s.extra?extraActive(s):[s.turn])[0],start=performance.now(),action=chooseBotAction(s,seat,now+ply*4000,{random:()=>.37});(timings[mode]||=[]).push(performance.now()-start);
      if(action){if(s.extra)applyExtra(s,seat,action,'test',now+ply*4000);else if(s.multi)applyMulti(s,seat,action,'test',now+ply*4000);else applyAction(s,seat,action,'test',now+ply*4000)}
    }
  }
  if(['classic','draft','atomic','missions','tandem'].includes(mode)){
    state=await get();if(state.phase==='playing')state=await cmd({type:'resign'});
    if(state.phase==='finished'){const configs=Object.values(state.bots).map(b=>b.level).sort();state=await cmd({type:'rematch'});assert.equal(state.phase,mode==='draft'?'drafting':'playing');assert.deepEqual(Object.values(state.bots).map(b=>b.level).sort(),configs);assert.equal(state.players[state.you],'Human')}
  }
  console.log('PASS API and legal play:',mode);
}
// Growing/shrinking the room preserves human seats and trims only excess bots.
token=crypto.randomUUID().replaceAll('-','').repeat(2);state=await call('/rooms',{name:'Human',token,mode:'four',duration:900,lobby:true},201);room=state.room;
for(const seat of ['p1','p2','p3'])state=await cmd({type:'add-bot',seat,level:'hard'});
state=await cmd({type:'propose-mode',mode:'classic',duration:300});assert.equal(state.mode,'classic');assert.equal(Object.keys(state.bots).length,1);assert.equal(state.players[state.you],'Human');assert.equal(state.roomVote,null);
// Two human votes still required; bots neither block nor impersonate a human.
state=await cmd({type:'remove-bot',seat:'b'});const guest=crypto.randomUUID().replaceAll('-','').repeat(2);state=await call(`/rooms/${room}/join`,{name:'Guest',token:guest});state=await get();state=await cmd({type:'propose-mode',mode:'three',duration:300,boardLayout:'compact'});assert.ok(state.roomVote);assert.equal(state.mode,'classic');const proposal=state.roomVote.id;state=await call(`/rooms/${room}/actions`,{id:crypto.randomUUID(),revision:state.revision,round:state.round,action:{type:'vote-mode',proposalId:proposal,approve:true}},200,guest);assert.equal(state.mode,'three');state=await get();state=await cmd({type:'add-bot',seat:'p2',level:'easy'});const revision=state.revision;const duplicate=crypto.randomUUID();state=await cmd({type:'set-bot',seat:'p2',level:'hard'},200,{id:duplicate});const repeated=await cmd({type:'set-bot',seat:'p2',level:'hard'},200,{id:duplicate,revision});assert.equal(repeated.revision,state.revision);const outsider=crypto.randomUUID().replaceAll('-','').repeat(2);await call(`/rooms/${room}/actions`,{id:crypto.randomUUID(),revision:state.revision,round:state.round,action:{type:'remove-bot',seat:'p2'}},403,outsider);
// Targeted tactics and information boundaries, beyond merely producing a legal move.
function duel(mode='classic',fen=new Chess().fen()){return {mode,fen,baseFen:fen,moves:[],phase:'playing',turn:'w',turnStartedAt:now,players:{w:'Bot',b:'Other'},bots:{w:{level:'hard'}},clocks:{w:900,b:900},plies:0,actions:[],captured:{w:[],b:[]},abilities:freshPowers(),portalIndex:0,scouts:{w:true,b:true},revealed:{w:[],b:[]},ended:null}}
let tactic=duel('classic','7k/5Q2/6K1/8/8/8/8/8 w - - 0 1');let action=chooseBotAction(tactic,'w',now,{random:()=>0});applyAction(tactic,'w',action,'mate',now);assert.equal(tactic.winner,'w','Hard bot takes mate in one');
const fogA=duel('fog'),fogB=duel('fog');for(const[s,to]of [[fogA,'a6'],[fogB,'h6']]){const c=new Chess(s.fen);c.remove('d8');c.put({type:'q',color:'b'},to);s.fen=s.baseFen=c.fen();assert.equal(visibleSquares(c,'w').has(to),false)}assert.deepEqual(chooseBotAction(fogA,'w',now,{random:()=>0}),chooseBotAction(fogB,'w',now,{random:()=>0}),'Hidden enemy placement cannot influence Fog evaluation');
tactic=initialExtra('atomic',900,'Bot');tactic.players.p1='Other';tactic.phase='playing';tactic.bots={p0:{level:'hard'}};tactic.extra.boards.A.pieces={a1:{color:'w',type:'k'},d1:{color:'w',type:'r'},d7:{color:'b',type:'p'},e8:{color:'b',type:'k'}};action=chooseBotAction(tactic,'p0',now,{random:()=>0});assert.equal(action.to,'d7');applyExtra(tactic,'p0',action,'blast',now);assert.equal(tactic.winner,'p0','Atomic bot exploits a winning explosion');
tactic=initialExtra('tandem',900,'Bot');for(const id of Object.keys(tactic.players))tactic.players[id]='Player';tactic.phase='playing';tactic.bots={p0:{level:'hard'}};tactic.extra.boards.A={fen:'7k/7p/5K2/8/8/8/8/6R1 w - - 0 1',baseFen:'7k/7p/5K2/8/8/8/8/6R1 w - - 0 1',moves:[],promoted:[]};tactic.extra.pockets.p0.n=1;action=chooseBotAction(tactic,'p0',now,{random:()=>0});assert.equal(action.type,'drop');applyExtra(tactic,'p0',action,'reserve',now);assert.equal(tactic.extra.pockets.p0.n,0);
tactic=duel('powers');tactic.captured.w=['r'];const cleared=new Chess(tactic.fen);cleared.remove('a1');tactic.fen=tactic.baseFen=cleared.fen();action=chooseBotAction(tactic,'w',now,{random:()=>0});assert.equal(action.type,'recall');applyAction(tactic,'w',action,'recall',now);assert.equal(tactic.captured.w.length,0);
tactic=initialExtra('realtime',900,'Bot');tactic.phase='playing';tactic.players.p1='Other';tactic.bots={p0:{level:'hard'}};for(const p of Object.values(tactic.extra.boards.A.pieces))p.readyAt=now+3000;assert.equal(chooseBotAction(tactic,'p0',now),null,'Realtime bot waits for cooldowns');
// Concurrent polls may evaluate and commit, but cannot apply one planned move twice.
state=await get();state=await cmd({type:'ready',ready:true});state=await call(`/rooms/${room}/actions`,{id:crypto.randomUUID(),revision:state.revision,round:state.round,action:{type:'ready',ready:true}},200,guest);const humanState=await raw();const humanMove=chooseBotAction({...humanState,bots:{...humanState.bots,p0:{level:'medium'}}},'p0',now,{random:()=>0});state=await cmd(humanMove);const guestState=await raw(),guestMove=chooseBotAction({...guestState,bots:{...guestState.bots,p1:{level:'medium'}}},'p1',now,{random:()=>0});state=await call(`/rooms/${room}/actions`,{id:crypto.randomUUID(),revision:state.revision,round:state.round,action:guestMove},200,guest);now+=2000;await Promise.all([get(),get(),get()]);state=await get();assert.equal(state.plies,3,'Concurrent requests produce one bot move');assert.equal(JSON.stringify(state).includes('botPlan'),false);
console.log('PASS: levels, authorization, automatic readiness/votes, all modes, draft, rematches, resizing, concurrency, mate, explosion tactics, reserves, powers, Fog secrecy and realtime cooldowns.');
console.log('Decision timings ms',Object.fromEntries(Object.entries(timings).map(([m,t])=>[m,{avg:+(t.reduce((a,b)=>a+b)/t.length).toFixed(2),max:+Math.max(...t).toFixed(2)}])));DB.close();
