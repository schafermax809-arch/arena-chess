import assert from 'node:assert/strict';
import fs from 'node:fs';
import {initialMulti,multiMoves,applyMulti} from '../../docs/multiplayer-rules.js';
import {hexRotate,hexCell,hexCells,validHex,hexLabel} from '../../docs/hex-rules.js';
import {armyColor,ARMY_COLORS} from '../../docs/multiplayer-colors.js';
const s=initialMulti('three',300,'A');s.phase='playing';s.turnStartedAt=1000;for(const id of Object.keys(s.players))s.players[id]=id;
assert.equal(s.multi.geometry,'hex-v1');assert.equal(hexCells().length,169);assert.equal(Object.keys(s.multi.board).length,48);
const mobility=[],kings=[];
for(let seat=0;seat<3;seat++){
  const pieces=Object.entries(s.multi.board).filter(([,p])=>p.owner===`p${seat}`);assert.equal(pieces.length,16);
  mobility.push(pieces.reduce((n,[square])=>n+multiMoves(s,square).length,0));
  kings.push(pieces.find(([,p])=>p.type==='k')[0].split(',').map(Number));
}
assert.deepEqual(mobility,[mobility[0],mobility[0],mobility[0]],'Identical starting mobility for all three armies');
const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]),Math.abs(a[0]+a[1]-b[0]-b[1]));
assert.equal(distance(kings[0],kings[1]),distance(kings[1],kings[2]));assert.equal(distance(kings[0],kings[1]),distance(kings[2],kings[0]),'No middle army: both opponents are equally distant');
for(const [square,piece]of Object.entries(s.multi.board)){
  const [q,r]=square.split(',').map(Number),rotated=hexCell(...hexRotate(q,r)),nextOwner=`p${(+piece.owner[1]+1)%3}`;
  assert.deepEqual(s.multi.board[rotated],{type:piece.type,owner:nextOwner});
  const expected=multiMoves(s,square).map(to=>hexCell(...hexRotate(...to.split(',').map(Number)))).sort();
  assert.deepEqual(multiMoves(s,rotated).sort(),expected,`Legal moves respect 120-degree symmetry at ${square}`);
}
for(const [q,r]of hexCells()){assert.deepEqual(hexRotate(...hexRotate(...hexRotate(q,r))),[q,r]);assert.equal(validHex(...hexRotate(q,r)),true)}
let state=structuredClone(s);
for(let ply=0;ply<18;ply++){const [from]=Object.entries(state.multi.board).find(([square,p])=>p.owner===state.turn&&multiMoves(state,square).length);const to=multiMoves(state,from)[0];applyMulti(state,state.turn,{type:'move',from,to},crypto.randomUUID(),2000+ply);assert.equal(Object.keys(state.multi.board).every(square=>validHex(...square.split(',').map(Number))),true)}
state=structuredClone(s);state.multi.board={'0,0':{owner:'p0',type:'p'},'0,-1':{owner:'p1',type:'p'},'-1,0':{owner:'p1',type:'n'},'1,-1':{owner:'p2',type:'b'}};
assert.deepEqual(multiMoves(state,'0,0').sort(),['-1,0','1,-1']);
state=structuredClone(s);state.multi.board={'0,-6':{owner:'p0',type:'p'},'4,0':{owner:'p1',type:'k'},'-4,0':{owner:'p2',type:'k'}};applyMulti(state,'p0',{type:'move',from:'0,-6',to:'0,-7'},crypto.randomUUID(),2000);assert.equal(state.multi.board['0,-7'].type,'q');
assert.equal(hexLabel('-7,6'),'a2');
// Existing unversioned three-player rooms keep the prior board until they expire.
state=initialMulti('four',300,'Legacy');state.mode='three';delete state.multi.geometry;assert.equal(multiMoves(state,'3,12').includes('3,10'),true);
assert.equal(armyColor('teams','p0'),armyColor('teams','p2'));assert.equal(armyColor('teams','p1'),armyColor('teams','p3'));assert.notEqual(armyColor('teams','p0'),armyColor('teams','p1'));
assert.equal(armyColor('juggernaut','p1'),armyColor('juggernaut','p3'));
for(const [name,color]of Object.entries(ARMY_COLORS))for(const type of ['P','R','N','B','Q','K']){const svg=fs.readFileSync(new URL(`../../docs/pieces/teams/${name}${type}.svg`,import.meta.url),'utf8');assert.equal(svg.includes(color),true);assert.equal(svg.includes('#fff'),false)}
console.log(`PASS: 169-cell hex board, 48 pieces, equal king distances and mobility (${mobility[0]} moves each), full rotational move symmetry, turns, pawn captures/promotion, legacy rooms and SVG team colors.`);
