import {teamMode} from './party-modes.js';

export const PING_TTL=8000;
export const PING_INTERVAL=700;
export const PING_KINDS=['attack','defend','move'];
export function pingTeam(s,seat){
  if(!s?.players?.[seat])return null;
  if(s.mode==='tandem')return ['p0','p3'].includes(seat)?'red':'blue';
  if(s.mode==='juggernaut')return seat==='p0'?null:'raiders';
  return teamMode(s.mode)?String(Number(seat.slice(1))%2):null;
}
export function validPingSquare(s,board,at){
  if(s.mode==='tandem')return ['A','B'].includes(board)&&typeof at==='string'&&/^[a-h][1-8]$/.test(at);
  if(!s.multi||board!=='main'||typeof at!=='string'||!/^\d{1,2},\d{1,2}$/.test(at))return false;
  const [x,y]=at.split(',').map(Number);
  if(`${x},${y}`!==at||x>13||y>13)return false;
  if(['relay','spellbound'].includes(s.mode))return x>=3&&x<=10&&y>=3&&y<=10;
  return (x>=3&&x<=10)||(y>=3&&y<=10);
}
