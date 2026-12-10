import fs from 'node:fs';
import {Chess} from '../docs/vendor/chess.js';
import {initialMulti,applyMulti,multiMoves,MULTI_MODES} from '../docs/multiplayer-rules.js';
import {initialExtra,applyExtra,extraLegal,extraPieces,extraSeat,EXTRA_MODES} from '../docs/extra-rules.js';
import {canControl} from '../docs/party-rules.js';
import {isParty} from '../docs/party-modes.js';
import {threeGeometry} from '../docs/three-rules.js';
const standard={},variant={},centers=new Map(threeGeometry().cells.map(c=>[c.at,c.center]));
const lines={Italian:'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O',"Queen’s Gambit":'d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3',"Caro-Kann":'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6',London:'d4 d5 Nf3 Nf6 Bf4 e6 e3 c5 c3 Nc6 Nbd2 Bd6',Sicilian:'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6',French:'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7',Scotch:'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nc3 Bb4'};
for(const[name,line]of Object.entries(lines)){const c=new Chess();for(const[ply,san]of line.split(' ').entries()){const key=c.fen().split(' ').slice(0,4).join(' '),m=c.move(san);(standard[key]||=[]).push({name,ply,from:m.from,to:m.to})}}
const formation=(s,id)=>Object.entries(s.multi?Object.fromEntries(Object.entries(s.multi.board).filter(([,p])=>isParty(s.mode)?canControl(s,id,p):p.owner===id)):Object.fromEntries(Object.entries(extraPieces(s,extraSeat(s.mode,id).board)).filter(([,p])=>p.color===extraSeat(s.mode,id).color))).map(([at,p])=>at+':'+p.type).sort().join(';');
function center(s,at){if(!s.multi)return 7-Math.abs(at.charCodeAt(0)-100.5)-Math.abs(Number(at[1])-4.5);if(s.multi.geometry==='three-v1'){const[x,y]=centers.get(at);return 14-Math.hypot(x-500,y-485)/40}const[x,y]=at.split(',').map(Number);return s.multi.geometry==='hex-v1'?14-Math.max(Math.abs(x),Math.abs(y),Math.abs(x+y)):14-Math.abs(x-6.5)-Math.abs(y-6.5)}
for(const mode of [...Object.keys(MULTI_MODES),...Object.keys(EXTRA_MODES)])for(const geometry of mode==='three'?['three-v1','hex-v1','cross']:['cross']){
 if(mode==='relay')continue;
 const initial=MULTI_MODES[mode]?initialMulti(mode,900,'Book',geometry):initialExtra(mode,900,'Book');initial.phase='playing';for(const id of Object.keys(initial.players))initial.players[id]='Book';
 for(const seat of Object.keys(initial.players))for(let style=0;style<2;style++){
  const s=structuredClone(initial),home=s.multi?s.multi.board:extraPieces(s,extraSeat(mode,seat).board),homeMinor=new Set(Object.entries(home).filter(([,p])=>['n','b'].includes(p.type)).map(([at])=>at));
  for(let turn=0;turn<4&&s.phase==='playing';turn++){
   s.turn=seat;if(s.multi){s.multi.cursor=s.multi.order?.indexOf(seat)||0}else {const b=s.extra.boards[extraSeat(mode,seat).board],color=extraSeat(mode,seat).color;if(b.pieces)b.turn=color;else{const f=b.fen.split(' ');f[1]=color;f[3]='-';b.fen=b.baseFen=f.join(' ');b.moves=[]}}
   const board=s.multi?s.multi.board:extraPieces(s,extraSeat(mode,seat).board),options=s.multi?Object.entries(board).filter(([,p])=>isParty(mode)?canControl(s,seat,p):p.owner===seat).flatMap(([from])=>multiMoves(s,from).map(to=>({type:'move',from,to}))):extraLegal(s,seat,1000+turn*4000);
   const choices=options.filter(a=>a.type==='move'&&!board[a.to]).map(a=>{const p=board[a.from],first=turn===0;let score=center(s,a.to)*3+(first?p.type==='p'?100:-100:homeMinor.has(a.from)&&['n','b'].includes(p.type)?100:-100);if(style&&first)score+=(a.from.charCodeAt(a.from.length-1)%2)*8;if(!first&&p.type==='n')score+=turn===1?10:0;return {a,score}}).sort((a,b)=>b.score-a.score);
   if(!choices.length)break;const a=choices[0].a,key=`${mode}:${s.multi?.geometry||'cross'}:${seat}:${formation(s,seat)}`;(variant[key]||=[]).push({...a,name:style?'Flexible development':'Central development',ply:turn*2});
   if(s.multi)applyMulti(s,seat,a,'book',1000+turn*4000);else applyExtra(s,seat,a,'book',1000+turn*4000);
  }
 }
}
fs.writeFileSync(new URL('./lib/opening-data.js',import.meta.url),`// Prepared legal opening lines; runtime moves still pass the tactical safety check.\nexport const STANDARD_BOOK=${JSON.stringify(standard)};\nexport const VARIANT_BOOK=${JSON.stringify(variant)};\n`);
console.log({standardPositions:Object.keys(standard).length,variantFormations:Object.keys(variant).length});
