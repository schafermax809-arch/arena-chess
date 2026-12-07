export const ARMY_COLORS={red:'#ce6963',blue:'#5b92ce',gold:'#dcaf49',green:'#66a884'};
import {teamMode} from './party-modes.js?v=party-2';
export function armyColor(mode,seat){if(teamMode(mode))return +seat[1]%2===0?'red':'blue';if(mode==='juggernaut')return seat==='p0'?'red':'blue';return ['red','blue','gold','green'][+seat[1]]}
export function seatName(mode,seat){if(mode==='spellbound')return `${+seat[1]%2===0?'Rot':'Blau'} ${+seat[1]<2?'Kommandant':'Magier'}`;if(teamMode(mode))return `${+seat[1]%2===0?'Rot':'Blau'} ${+seat[1]<2?1:2}`;if(mode==='juggernaut')return seat==='p0'?'Boss':`Jäger ${seat[1]}`;return ['Rot','Blau','Gold','Grün'][+seat[1]]}
