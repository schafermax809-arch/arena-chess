import {Chess} from './vendor/chess.js';
// Small, parity-tested adapter to this vendored chess.js version. Search avoids
// SAN construction, but uses the same legal generator and move implementation.
const square=n=>String.fromCharCode(97+(n&15))+(8-(n>>4));
export const coreAction=m=>({type:'move',from:square(m.from),to:square(m.to),...(m.promotion?{promotion:m.promotion}:{})});
export function legalCore(c,checks=false){return c._moves().map(m=>{const a=coreAction(m);if(checks){c._makeMove(m);try{if(c.isCheck())a.san=c._moves().length?'+':'#'}finally{c._undoMove()}}return a})}
export function playCore(c,a){const m=c._moves().find(m=>square(m.from)===a.from&&square(m.to)===a.to&&(!m.promotion||m.promotion===(a.promotion||'q')));if(!m)throw Error('Illegal search move');c._makeMove(m);return {...coreAction(m),color:m.color,piece:m.piece,captured:m.captured,san:'',flags:(m.flags&8?'e':'')+(m.flags&32?'k':'')+(m.flags&64?'q':'')};}
