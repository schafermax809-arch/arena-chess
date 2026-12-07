import {MODE_NAMES} from './mode-names.js';
import { Chess } from './vendor/chess.js';
export { Chess };
export const MODES = {
  classic: {name:MODE_NAMES.classic,title:MODE_NAMES.classic,description:'Spiele nach den klassischen Schachregeln.',rules:['Die vertrauten Schachregeln, inklusive Rochade, en passant und Bauernumwandlung.','Weiß beginnt. Wer den gegnerischen König schachmatt setzt, gewinnt.','Die Uhr startet mit der ersten Figurenauswahl.']},
  powers: {name:MODE_NAMES.powers,title:MODE_NAMES.powers,description:'Vier Fähigkeiten mit aufladbarer Energie und Abklingzeiten.',rules:['Jede Seite beginnt mit 3 Energiepunkten. Nach jeweils zwei normalen eigenen Zügen wird ein Energiepunkt bis zum Maximum von 3 aufgeladen.','Jede Fähigkeit kostet einen Zug. Normale eigene Züge verkürzen ihre Abklingzeit.','Figurentausch: 1 Energie, 2 normale Züge Abklingzeit. Tausche zwei verschiedene eigene Offiziere.','Teleport: 2 Energie, 3 normale Züge Abklingzeit. Versetze einen eigenen Offizier auf ein freies Feld.','Wiederkehr: 2 Energie, 3 normale Züge Abklingzeit. Hole einen geschlagenen eigenen Turm, Läufer oder Springer auf ein freies Feld deiner ersten zwei Reihen zurück.','Vorstoß: 1 Energie, 2 normale Züge Abklingzeit. Ziehe einen Bauern ein bis drei freie Felder vorwärts. Kein Überspringen, Schlagen oder Umwandeln.','Im Schach sind Fähigkeiten gesperrt. Dein König muss geschützt bleiben. Nach einer Fähigkeit verfallen deine Rochaderechte.']},
  chaos: {name:MODE_NAMES.chaos,title:MODE_NAMES.chaos,description:'Die Portale wechseln nach jeweils drei Runden ihre Position.',rules:['Zwei Portalpaare verbinden entfernte Felder. Beide Paare sind auf dem Brett markiert.','Landet ein Offizier oder Bauer mit einem normalen legalen Zug auf einem Portal und ist das Partnerfeld leer, wird er sofort dorthin versetzt. Der König nutzt keine Portale.','Ist das Partnerfeld besetzt, bleibt die Figur auf dem Eingangsfeld. Ein Zug, der nach dem Transport den eigenen König gefährdet, ist gesperrt.','Nach jeweils sechs Zügen wandern die Portalpaare. Vorhandene Figuren bleiben dabei stehen. Schach und Angriffe werden von den tatsächlichen Figurenpositionen aus gewertet.']},
  draft: {name:MODE_NAMES.draft,title:MODE_NAMES.draft,description:'Stelle deine eigene Grundreihe zusammen.',rules:['Beide Seiten wählen vor der Partie sieben Offiziere mit jeweils 31 Punkten Budget.','Dame: 9 Punkte. Turm: 5. Läufer und Springer: je 3. Mehrere Damen sind erlaubt.','Der König steht auf e1 beziehungsweise e8. Die gewählten Figuren füllen die übrigen Plätze von links nach rechts. Die acht Bauern bleiben.','Danach gelten die normalen Schachregeln. In diesem Modus gibt es keine Rochade.']},
  fog: {name:MODE_NAMES.fog,title:MODE_NAMES.fog,description:'Spiele mit verdeckten gegnerischen Figuren und einmaliger Aufklärung.',rules:['Du siehst deine eigenen Figuren und die Felder, die sie angreifen oder mit einem legalen Zug erreichen. Alles andere bleibt im Nebel.','Einmal pro Partie und Seite kannst du mit Aufklärung ein Feld und seine bis zu acht Nachbarfelder bis zum Ende deines Zuges aufdecken. Das verbraucht keinen Zug.','Nach jedem Zug wird das Brett verdeckt. Gib das Gerät weiter, dann deckt die andere Seite ihre Ansicht auf. Währenddessen pausieren die Uhren.','Es gelten die normalen Schachregeln einschließlich Schach und Matt. Der Zugverlauf ist während der Partie ausgeblendet.']}
};
export const NAMES={p:'Bauer',r:'Turm',n:'Springer',b:'Läufer',q:'Dame',k:'König'};
export const COLORS={w:'Weiß',b:'Schwarz'};
export function swapPosition(chess,a,b){
  const one=chess.get(a),two=chess.get(b),color=chess.turn();
  if(!one||!two||a===b||one.color!==color||two.color!==color||['k','p'].includes(one.type)||['k','p'].includes(two.type)||one.type===two.type||chess.isCheck())return null;
  const temp=new Chess(chess.fen());temp.remove(a);temp.remove(b);temp.put(one,b);temp.put(two,a);
  const parts=temp.fen().split(' ');parts[2]=parts[2].replace(color==='w'?/[KQ]/g:/[kq]/g,'')||'-';parts[3]='-';parts[4]=String(Number(parts[4])+1);
  temp.load(parts.join(' '));if(temp.isCheck())return null;
  parts[1]=color==='w'?'b':'w';if(color==='b')parts[5]=String(Number(parts[5])+1);
  try{return new Chess(parts.join(' ')).fen()}catch{return null}
}
export function draftFen(white,black){
  const rank=(arr,color)=>{let i=0;return Array.from({length:8},(_,n)=>{const p=n===4?'k':arr[i++];return color==='w'?p.toUpperCase():p}).join('')};
  return `${rank(black,'b')}/pppppppp/8/8/8/8/PPPPPPPP/${rank(white,'w')} w - - 0 1`;
}
export function visibleSquares(chess,color=chess.turn()){
  if(color!==chess.turn()){const parts=chess.fen().split(' ');parts[1]=color;parts[3]='-';chess=new Chess(parts.join(' '))}
  const squares=new Set();
  for(const row of chess.board())for(const p of row)if(p?.color===color)squares.add(p.square);
  for(const move of chess.moves({verbose:true}))squares.add(move.to);
  for(const file of 'abcdefgh')for(let rank=1;rank<=8;rank++){const sq=file+rank;if(chess.isAttacked(sq,color))squares.add(sq)}
  return squares;
}
export function pieceSVG(type,color){return `<img class="piece" src="pieces/${color}${type.toUpperCase()}.svg" alt="" draggable="false" aria-hidden="true">`}
export const PORTAL_LAYOUTS=[ [['d4','f6'],['e5','c3']], [['c4','f5'],['f3','c6']], [['b4','g5'],['d6','e3']] ];
export function powerPosition(chess,kind,from,to,type){
  const color=chess.turn();if(chess.isCheck()||chess.get(to))return null;
  const next=new Chess(chess.fen());
  if(kind==='teleport'){const p=next.get(from);if(!p||p.color!==color||['p','k'].includes(p.type))return null;next.remove(from);next.put(p,to)}
  else if(kind==='recall'){if(!['r','b','n'].includes(type)||!(color==='w'?['1','2']:['7','8']).includes(to[1]))return null;next.put({type,color},to)}
  else if(kind==='advance'){
    const p=next.get(from),distance=(+to[1]-Number(from?.[1]))*(color==='w'?1:-1);
    if(!p||p.color!==color||p.type!=='p'||from[0]!==to[0]||distance<1||distance>3||['1','8'].includes(to[1]))return null;
    for(let i=1;i<=distance;i++)if(next.get(from[0]+(+from[1]+i*(color==='w'?1:-1))))return null;
    next.remove(from);next.put(p,to);
  }else return null;
  const king=next.board().flat().find(p=>p?.color===color&&p.type==='k');if(next.isAttacked(king.square,color==='w'?'b':'w'))return null;
  const parts=next.fen().split(' ');parts[1]=color==='w'?'b':'w';parts[2]=parts[2].replace(color==='w'?/[KQ]/g:/[kq]/g,'')||'-';parts[3]='-';parts[4]=['recall','advance'].includes(kind)?'0':String(+parts[4]+1);if(color==='b')parts[5]=String(+parts[5]+1);
  try{return new Chess(parts.join(' ')).fen()}catch{return null}
}
export function portalMove(chess,move,portals){
  const next=new Chess(chess.fen());let made;try{made=next.move({from:move.from,to:move.to,promotion:move.promotion||'q'})}catch{return null}
  const pair=portals.find(pair=>pair.includes(move.to)),exit=pair?.find(s=>s!==move.to);
  if(made.piece==='k'||!exit||next.get(exit))return {fen:next.fen(),exit:move.to,transported:false};
  const piece=next.get(move.to);next.remove(move.to);next.put(piece,exit);
  const king=next.board().flat().find(p=>p?.color===made.color&&p.type==='k');if(next.isAttacked(king.square,made.color==='w'?'b':'w'))return null;
  const parts=next.fen().split(' ');parts[3]='-';return {fen:parts.join(' '),exit,transported:true};
}
export function portalMoves(chess,portals){const entries=new Set(portals.flat());return chess.moves({verbose:true}).flatMap(m=>{if(m.piece==='k'||!entries.has(m.to))return [{...m,exit:m.to,transported:false}];const outcome=portalMove(chess,m,portals);return outcome?[{...m,...outcome}]:[]})}
export function scanSquares(center){const result=[];for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++){const f=center.charCodeAt(0)+x,r=+center[1]+y;if(f>=97&&f<=104&&r>=1&&r<=8)result.push(String.fromCharCode(f)+r)}return result}
