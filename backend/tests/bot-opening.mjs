import assert from 'node:assert/strict';
import {chooseBotAction} from '../lib/bots.js';
import {applyAction} from '../lib/arena.js';
import {initialMulti,applyMulti,MULTI_MODES} from '../../docs/multiplayer-rules.js';
import {initialExtra,applyExtra,extraActive,extraSeat,extraPieces,EXTRA_MODES} from '../../docs/extra-rules.js';
import {Chess} from '../../docs/game.js';
import {freshPowers} from '../../docs/abilities.js';
function duel(mode){const fen=new Chess().fen();return {mode,fen,baseFen:fen,moves:[],phase:'playing',turn:'w',turnStartedAt:1000,players:{w:'White',b:'Black'},bots:{},clocks:{w:900,b:900},plies:0,actions:[],captured:{w:[],b:[]},abilities:freshPowers(),portalIndex:0,scouts:{w:true,b:true},revealed:{w:[],b:[]},ended:null}}
const modes=['classic','powers','chaos','draft','fog',...Object.keys(MULTI_MODES),...Object.keys(EXTRA_MODES)];
for(const level of ['easy','medium','hard'])for(const mode of modes){
  const s=MULTI_MODES[mode]?initialMulti(mode,900,'Player','three-v1'):EXTRA_MODES[mode]?initialExtra(mode,900,'Player'):duel(mode);s.phase='playing';s.bots={};
  for(const id of Object.keys(s.players)){s.players[id]='Player '+id;s.bots[id]={level}}
  let seed=127,random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const history=Object.fromEntries(Object.keys(s.players).map(id=>[id,[]]));
  for(let ply=0;ply<(s.multi?32:24)&&s.phase==='playing';ply++){
    const active=s.extra?extraActive(s):[s.turn],seat=active[ply%active.length],board=s.multi?s.multi.board:s.extra?extraPieces(s,extraSeat(mode,seat).board):Object.fromEntries(new Chess(s.fen).board().flat().filter(Boolean).map(p=>[p.square,p]));
    const action=chooseBotAction(s,seat,1000+ply*4000,{random});if(!action)continue;
    if(action.from)history[seat].push({type:board[action.from].type,from:action.from,to:action.to,capture:!!board[action.to]});
    if(s.multi)applyMulti(s,seat,action,'opening-'+ply,1000+ply*4000);else if(s.extra)applyExtra(s,seat,action,'opening-'+ply,1000+ply*4000);else applyAction(s,seat,action,'opening-'+ply,1000+ply*4000);
  }
  for(const[seat,moves]of Object.entries(history))if(moves.length>=6){
    assert.ok(moves.slice(0,6).some(m=>['n','b'].includes(m.type)),`${level} ${mode} ${seat} must develop a minor piece: ${JSON.stringify(moves)}`);
    if(level!=='easy'&&['classic','draft','powers'].includes(mode))assert.ok(new Set(moves.slice(0,8).filter(m=>['n','b'].includes(m.type)).map(m=>m.from)).size>=2,`${mode} ${level}: develop multiple officers`);
  }
  console.log('PASS opening',level,mode,Object.entries(history).map(([id,moves])=>id+': '+moves.slice(0,6).map(m=>m.type.toUpperCase()+m.from+'-'+m.to).join(' ')).join(' | '));
}
console.log('PASS: all 15 modes at all three levels develop officers during opening play; stronger duel bots develop multiple pieces.');
