import {STANDARD_BOOK,VARIANT_BOOK} from './opening-data.js';
import {extraSeat,extraPieces} from '../../docs/extra-rules.js';
import {canControl} from '../../docs/party-rules.js';
import {isParty} from '../../docs/party-modes.js';
export const openingKey=fen=>fen.split(' ').slice(0,4).join(' ');
export function formationKey(s,seat){
  const board=s.multi?Object.fromEntries(Object.entries(s.multi.board).filter(([,p])=>isParty(s.mode)?canControl(s,seat,p):p.owner===seat)):Object.fromEntries(Object.entries(extraPieces(s,extraSeat(s.mode,seat).board)).filter(([,p])=>p.color===extraSeat(s.mode,seat).color));
  return Object.entries(board).map(([at,p])=>at+':'+p.type).sort().join(';');
}
export function bookCandidates(s,seat,legal,level){
  if(s.plies>(s.multi?Object.keys(s.players).length*6:14)||s.mode==='fog'||s.mode==='fogteams')return [];
  const fen=s.multi?.fen||s.extra?.boards[extraSeat(s.mode,seat).board]?.fen||s.fen;
  const source=fen?STANDARD_BOOK[openingKey(fen)]||[]:VARIANT_BOOK[`${s.mode}:${s.multi?.geometry||'cross'}:${seat}:${formationKey(s,seat)}`]||[];
  const max=level==='easy'?4:level==='medium'?8:12;
  return source.filter(entry=>entry.ply<max).flatMap(entry=>legal.filter(a=>a.type==='move'&&a.from===entry.from&&a.to===entry.to&&(!a.promotion||a.promotion==='q')));
}
