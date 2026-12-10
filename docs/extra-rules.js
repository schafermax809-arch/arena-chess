import {MODE_NAMES} from './mode-names.js';
import {Chess} from './vendor/chess.js';
import {legalCore,playCore} from './chess-core.js';
const standard=['Es gelten die normalen Schachregeln mit Schachmatt, Rochade, en passant und Bauernumwandlung.'];
export const EXTRA_MODES={
  tandem:{name:MODE_NAMES.tandem,count:4,description:'Spielt auf zwei Brettern und gebt Schlagfiguren an euren Partner weiter.',rules:[...standard,'Rot spielt mit Weiß auf Brett A und Schwarz auf Brett B gegen Blau. Beide Bretter laufen unabhängig.','Geschlagene Figuren landen als Reserve beim Partner. Eine Reservefigur darf statt eines Zugs auf ein freies Feld eingesetzt werden. Bauern dürfen nicht auf die erste oder letzte Reihe.','Umgewandelte Bauern werden beim Weitergeben wieder zu Bauern. Einsetzen darf ein Schach abwehren oder Schach geben.','Schachmatt, Aufgabe oder Zeitablauf auf einem Brett entscheidet die Partie für das andere Team. Patt ergibt Remis.']},
  atomic:{name:MODE_NAMES.atomic,count:2,description:'Jeder Schlag sprengt auch die umliegenden Felder.',rules:['Beim Schlagen verschwinden Angreifer, Opfer und alle angrenzenden Figuren. Umliegende Bauern überleben; Bauern auf dem Schlagfeld verschwinden.','Dein König darf weder durch deinen Zug explodieren noch einer gegnerischen Explosion ausgesetzt werden. Ein König kann deshalb nicht schlagen.','Du gewinnst durch die Explosion des gegnerischen Königs oder durch Schachmatt. Keine Rochade und kein en passant.']},
  hill:{name:MODE_NAMES.hill,count:2,description:'Halte mit deinem König die Brettmitte für eine Runde.',rules:[...standard,'Die Zielfelder sind d4, e4, d5 und e5.','Erreicht dein König die Mitte, muss er dort den nächsten gegnerischen Zug überstehen, ohne im Schach zu stehen. Dann gewinnst du. Schach unterbricht das Halten.','Schachmatt gewinnt ebenfalls.']},
  shrinking:{name:MODE_NAMES.shrinking,count:2,description:'Die äußeren Felder verschwinden nach jeweils sechs Runden.',rules:['Königsschlag statt Schachmatt. Nach jeweils zwölf einzelnen Zügen verschwindet der äußerste verbleibende Ring samt Figuren.','Der nächste gefährdete Ring wird vorher markiert. Verliert nur eine Seite ihren König, gewinnt die andere; verschwinden beide gleichzeitig, ist es Remis.','Bauern werden an der gegenüberliegenden Grenze des verbleibenden Bretts umgewandelt. Keine Rochade und kein en passant. Nach dem letzten Ring ist es Remis.']},
  realtime:{name:MODE_NAMES.realtime,count:2,description:'Zieht gleichzeitig mit drei Sekunden Pause pro bewegter Figur.',rules:['Beide Seiten dürfen gleichzeitig ziehen. Jede bewegte Figur braucht danach drei Sekunden Pause. Andere eigene Figuren bleiben beweglich.','Die Serverreihenfolge entscheidet bei gleichzeitigen Aktionen. Ein inzwischen geschlagener oder blockierter Zug wird abgelehnt.','Königsschlag statt Schachmatt. Keine Rochade und kein en passant. Nach Ablauf der gemeinsamen Spielzeit ist es Remis.']},
  missions:{name:MODE_NAMES.missions,count:2,description:'Erfülle deinen verborgenen Auftrag oder setze deinen Gegner matt.',rules:[...standard,'Jede Seite bekommt einen privaten Auftrag mit zwei Aufgaben: eine bestimmte Figur auf ein Zielfeld bringen und zwei gegnerische Figuren schlagen.','Beide Fortschritte bleiben erhalten, auch wenn die eingesetzte Figur das Ziel später verlässt. Sind beide Aufgaben erfüllt, gewinnst du sofort.','Dein Gegenüber erhält deinen Auftrag und Fortschritt nicht. Nach der Partie werden beide Aufträge aufgedeckt. Schachmatt gewinnt ebenfalls.']}
};
export const isExtra=mode=>Object.hasOwn(EXTRA_MODES,mode);
export const extraSeats=mode=>Array.from({length:EXTRA_MODES[mode].count},(_,i)=>'p'+i);
export const extraSeat=(mode,seat)=>{const n=Number(seat?.[1]);return {board:mode==='tandem'&&n>=2?'B':'A',color:n%2?'b':'w',team:n===0||n===3?'red':'blue'}};
export const partnerSeat=seat=>'p'+(3-Number(seat[1]));
export const extraSeatLabel=(mode,seat)=>{const p=extraSeat(mode,seat);return mode==='tandem'?`${p.team==='red'?'Rot':'Blau'} auf ${p.board} (${p.color==='w'?'Weiß':'Schwarz'})`:p.color==='w'?'Weiß':'Schwarz'};
const other=color=>color==='w'?'b':'w',sq=(x,y)=>String.fromCharCode(97+x)+(y+1),xy=s=>[s.charCodeAt(0)-97,Number(s[1])-1];
export const validSquare=s=>typeof s==='string'&&/^[a-h][1-8]$/.test(s);
const fail=message=>{throw Object.assign(new Error(message),{status:400})};
const orth=[[1,0],[-1,0],[0,1],[0,-1]],diag=[[1,1],[1,-1],[-1,1],[-1,-1]],knights=[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];
export const insideRing=(square,ring=0)=>{if(!validSquare(square))return false;const[x,y]=xy(square);return Math.min(x,y,7-x,7-y)>=ring};
export const ringOf=square=>{const[x,y]=xy(square);return Math.min(x,y,7-x,7-y)};
export const centerSquares=['d4','e4','d5','e5'];
const kingSquare=(pieces,color)=>Object.keys(pieces).find(s=>pieces[s].color===color&&pieces[s].type==='k');
const chessPieces=c=>Object.fromEntries(c.board().flat().filter(Boolean).map(p=>[p.square,{color:p.color,type:p.type}]));
export function extraPieces(state,board='A'){const b=state.extra.boards[board];return b.pieces||chessPieces(new Chess(b.fen))}
function newBoard(raw=false){const chess=new Chess();return raw?{pieces:Object.fromEntries(Object.entries(chessPieces(chess)).map(([s,p])=>[s,{...p,id:p.color+s,readyAt:0}])),turn:'w'}:{fen:chess.fen(),baseFen:chess.fen(),moves:[],promoted:[]}}
function newMission(color){const bytes=crypto.getRandomValues(new Uint8Array(2)),kind=['p','n','b'][bytes[0]%3],files={p:['d','e'],n:['c','f'],b:['b','g']}[kind];return {piece:kind,target:files[bytes[1]%2]+(color==='w'?'5':'4'),arrived:false,captures:0}}
export function initialExtra(mode,duration,name){
  const ids=extraSeats(mode),raw=['atomic','shrinking','realtime'].includes(mode);
  const s={mode,duration,phase:'waiting',players:Object.fromEntries(ids.map((id,i)=>[id,i?null:name])),clocks:Object.fromEntries(ids.map(id=>[id,duration])),turn:'p0',turnStartedAt:null,plies:0,actions:[],ended:null,winner:null,lastEvent:null,receipts:[],extra:{boards:{A:newBoard(raw),...(mode==='tandem'?{B:newBoard()}: {})},seatHashes:{},pockets:Object.fromEntries(ids.map(id=>[id,{p:0,n:0,b:0,r:0,q:0}])),ring:0,holding:null,missions:mode==='missions'?{p0:newMission('w'),p1:newMission('b')}:null}};
  return s;
}
export function extraActive(s){if(s.mode==='realtime')return ['p0','p1'];return extraSeats(s.mode).filter(id=>{const seat=extraSeat(s.mode,id),b=s.extra.boards[seat.board];return (b.turn||b.fen.split(' ')[1])===seat.color})}
function finish(s,winner,reason){s.phase='finished';s.winner=winner;s.ended=winner===null?`Remis: ${reason}`:s.mode==='tandem'?`Team ${winner==='red'?'Rot':'Blau'} gewinnt durch ${reason}.`:`${s.players[winner]} gewinnt durch ${reason}.`}
export function settleExtra(s,now){
  if(s.phase!=='playing'||s.turnStartedAt===null)return false;
  const elapsed=Math.max(0,now-s.turnStartedAt)/1000,active=extraActive(s);for(const id of active)s.clocks[id]=Math.max(0,s.clocks[id]-elapsed);s.turnStartedAt=now;
  const expired=active.filter(id=>s.clocks[id]===0);if(!expired.length)return false;
  if(s.mode==='realtime')finish(s,null,'Spielzeit abgelaufen.');
  else if(s.mode==='tandem'){const teams=new Set(expired.map(id=>extraSeat(s.mode,id).team));finish(s,teams.size===2?null:teams.has('red')?'blue':'red','Zeitablauf')}
  else finish(s,expired[0]==='p0'?'p1':'p0','Zeitablauf');
  s.lastEvent={type:'timeout',id:crypto.randomUUID()};return true;
}
function restore(board){const c=new Chess(board.baseFen);for(const san of board.moves)c.move(san);return c}
function geometric(pieces,from,ring=0,attacks=false){
  const piece=pieces[from];if(!piece)return [];const[x,y]=xy(from),result=[];
  const add=(a,b)=>{const to=sq(a,b);if(a<0||a>7||b<0||b>7||!insideRing(to,ring))return false;const target=pieces[to];if(target?.color!==piece.color)result.push(to);return !target};
  if(piece.type==='p'){
    const d=piece.color==='w'?1:-1;
    for(const a of [-1,1]){const to=sq(x+a,y+d);if(x+a>=0&&x+a<8&&y+d>=0&&y+d<8&&insideRing(to,ring)&&(attacks||pieces[to]?.color===other(piece.color)))result.push(to)}
    if(!attacks&&insideRing(sq(x,y+d),ring)&&!pieces[sq(x,y+d)]){result.push(sq(x,y+d));if(y===(piece.color==='w'?1:6)&&insideRing(sq(x,y+2*d),ring)&&!pieces[sq(x,y+2*d)])result.push(sq(x,y+2*d))}
  }else if(piece.type==='n')for(const[a,b]of knights)add(x+a,y+b);
  else if(piece.type==='k')for(const[a,b]of [...orth,...diag])add(x+a,y+b);
  else for(const[a,b]of piece.type==='r'?orth:piece.type==='b'?diag:[...orth,...diag])for(let n=1;n<8;n++)if(!add(x+a*n,y+b*n))break;
  return result;
}
export function atomicDanger(pieces,color){
  const king=kingSquare(pieces,color),enemyKing=kingSquare(pieces,other(color));if(!king)return true;if(!enemyKing)return false;const[kx,ky]=xy(king),[ex,ey]=xy(enemyKing);
  for(const from of Object.keys(pieces).filter(s=>pieces[s].color!==color))for(const to of geometric(pieces,from))if(pieces[to]?.color===color){const[x,y]=xy(to);if(Math.max(Math.abs(x-kx),Math.abs(y-ky))<=1&&Math.max(Math.abs(x-ex),Math.abs(y-ey))>1)return true}
  return false;
}
export function extraOutcome(pieces,move,mode,ring){
  const next=structuredClone(pieces),p=next[move.from],captured=next[move.to],explosion=[];delete next[move.from];next[move.to]=p;
  if(p.type==='p'&&Number(move.to[1])===(p.color==='w'?8-ring:1+ring)){p.type=move.promotion||'q';p.promoted=true}
  if(mode==='atomic'&&captured){const[x,y]=xy(move.to);for(let a=x-1;a<=x+1;a++)for(let b=y-1;b<=y+1;b++){const at=sq(a,b);if(a<0||a>7||b<0||b>7)continue;explosion.push(at);if(at===move.to||next[at]?.type!=='p')delete next[at]}}
  return {pieces:next,captured,explosion};
}
function rawLegal(s,color,now){
  const pieces=s.extra.boards.A.pieces,ring=s.extra.ring,result=[];
  for(const from of Object.keys(pieces)){
    const p=pieces[from];if(p.color!==color||(s.mode==='realtime'&&p.readyAt>now))continue;
    for(const to of geometric(pieces,from,ring))for(const promotion of p.type==='p'&&Number(to[1])===(color==='w'?8-ring:1+ring)?['q','r','b','n']:[null]){
      const m={type:'move',board:'A',from,to,pieceId:p.id,...(promotion?{promotion}: {})};
      if(s.mode==='atomic'){const out=extraOutcome(pieces,m,s.mode,ring).pieces;if(!kingSquare(out,color)||atomicDanger(out,color))continue}
      result.push(m);
    }
  }
  return result;
}
function dropFen(c,color,type,to){
  if(c.get(to)||type==='k'||type==='p'&&['1','8'].includes(to[1]))return null;
  const next=new Chess(c.fen());if(!next.put({type,color},to))return null;const king=next.board().flat().find(p=>p?.color===color&&p.type==='k');if(next.isAttacked(king.square,other(color)))return null;
  const parts=next.fen().split(' ');parts[1]=other(color);parts[3]='-';parts[4]='0';if(color==='b')parts[5]=String(+parts[5]+1);return parts.join(' ');
}
export function extraLegal(s,seat,now=Date.now(),search=false){
  if(s.phase!=='playing'||!s.players[seat]||!extraSeats(s.mode).includes(seat)||!extraActive(s).includes(seat))return [];
  const{color,board}=extraSeat(s.mode,seat),b=s.extra.boards[board];if(b.pieces)return rawLegal(s,color,now);
  const c=new Chess(b.fen),result=(search?legalCore(c,true):c.moves({verbose:true})).map(m=>({type:'move',board,from:m.from,to:m.to,...(m.promotion?{promotion:m.promotion}: {}),...(search&&m.san?{san:m.san}:{})}));
  if(s.mode==='tandem')for(const type of Object.keys(s.extra.pockets[seat]))if(s.extra.pockets[seat][type]>0)for(let y=0;y<8;y++)for(let x=0;x<8;x++){const to=sq(x,y);if(dropFen(c,color,type,to))result.push({type:'drop',board,piece:type,to})}
  return result;
}
function checkStandardEnd(s,board){
  const b=s.extra.boards[board],c=restore(b),next=extraSeats(s.mode).find(id=>{const seat=extraSeat(s.mode,id);return seat.board===board&&seat.color===c.turn()});
  if(!extraLegal(s,next).length){if(c.isCheck())finish(s,s.mode==='tandem'?(extraSeat(s.mode,next).team==='red'?'blue':'red'):next==='p0'?'p1':'p0','Schachmatt');else finish(s,null,'Patt.');return}
  if(s.mode!=='tandem'&&(c.isThreefoldRepetition()||c.isDrawByFiftyMoves()||s.mode!=='hill'&&c.isInsufficientMaterial()))finish(s,null,'Remisstellung.');
}
export function applyExtra(s,seat,action,id,now,search=false){
  if(s.phase!=='playing')throw Object.assign(new Error('Die Partie ist noch nicht gestartet oder bereits beendet.'),{status:409});
  if(!extraSeats(s.mode).includes(seat))fail('Dieser Spielplatz ist ungültig.');
  const info=extraSeat(s.mode,seat);
  if(action?.type==='resign'){finish(s,s.mode==='tandem'?(info.team==='red'?'blue':'red'):seat==='p0'?'p1':'p0','Aufgabe');s.lastEvent={type:'resign',color:seat,id};return}
  if(!validSquare(action?.to)||action.type!=='drop'&&!validSquare(action?.from))fail('Wähle gültige Felder.');
  if(action.board&&action.board!==info.board)fail('Du spielst auf deinem eigenen Brett.');
  const legal=search?[action]:extraLegal(s,seat,now),move=legal.find(m=>m.type===action.type&&m.from===action.from&&m.to===action.to&&m.piece===action.piece&&(!m.promotion||m.promotion===(action.promotion||'q')));
  if(!move)fail('Dieser Zug ist jetzt nicht möglich. Prüfe Brett und Abklingzeit.');
  const b=s.extra.boards[info.board];let capture=null,event={id,type:move.type,board:info.board,from:move.from,to:move.to,color:seat};
  if(b.pieces){
    if(s.mode==='realtime'&&action.pieceId!==b.pieces[move.from].id)fail('Diese Figur steht nicht mehr auf dem gewählten Feld.');
    const out=extraOutcome(b.pieces,move,s.mode,s.extra.ring);b.pieces=out.pieces;capture=out.captured;if(event.type==='move'&&b.pieces[move.to])b.pieces[move.to].readyAt=now+3000;
    event.explosion=out.explosion;b.turn=other(info.color);
  }else{
    const c=search?new Chess(b.fen):restore(b);
    if(move.type==='drop'){b.fen=dropFen(c,info.color,move.piece,move.to);b.baseFen=b.fen;b.moves=[];s.extra.pockets[seat][move.piece]--}
    else{
      const made=search?playCore(c,move):c.move({from:move.from,to:move.to,promotion:move.promotion||'q'}),capturedAt=made.flags.includes('e')?move.to[0]+move.from[1]:move.to;
      capture=made.captured?{type:made.captured,promoted:b.promoted.includes(capturedAt)}:null;
      const movedPromotion=b.promoted.includes(move.from);b.promoted=b.promoted.filter(sq=>sq!==move.from&&sq!==capturedAt);if(made.promotion||movedPromotion)b.promoted.push(move.to);
      b.moves.push(made.san);b.fen=c.fen();if(search){b.baseFen=b.fen;b.moves=[]}event.san=made.san;
    }
    if(capture&&s.mode==='tandem'){const to=partnerSeat(seat),piece=capture.promoted?'p':capture.type;s.extra.pockets[to][piece]++;event.transfer={to,piece}}
  }
  s.plies++;s.actions.push({color:seat,board:info.board,san:event.san||(move.type==='drop'?`${move.piece.toUpperCase()}@${move.to}`:`${move.from} → ${move.to}`)});s.actions=s.actions.slice(-120);s.turnStartedAt=now;
  if(s.mode==='shrinking'&&s.plies%12===0){const ring=s.extra.ring;event.vanished=Object.keys(b.pieces).filter(at=>ringOf(at)===ring);for(const at of event.vanished)delete b.pieces[at];s.extra.ring++;s.actions.push({special:`Ring ${ring+1} ist verschwunden.`})}
  if(b.pieces){
    const kings=['w','b'].filter(c=>kingSquare(b.pieces,c));if(kings.length<2)finish(s,kings.length? kings[0]==='w'?'p0':'p1':null,s.mode==='atomic'?'Königsexplosion':s.mode==='shrinking'?'Königsverlust':'Königsschlag');
    else if(!search&&s.mode==='atomic'&&!extraLegal(s,seat==='p0'?'p1':'p0',now).length)finish(s,atomicDanger(b.pieces,other(info.color))?seat:null,atomicDanger(b.pieces,other(info.color))?'Schachmatt':'Patt.');
  }else{
    const c=restore(b);
    if(s.mode==='hill'){
      const holding=s.extra.holding;
      if(holding&&holding.seat!==seat){const held=extraSeat(s.mode,holding.seat).color,king=kingSquare(chessPieces(c),held);if(centerSquares.includes(king)&&!c.isAttacked(king,other(held)))finish(s,holding.seat,'Halten der Brettmitte');s.extra.holding=null}
      const king=kingSquare(chessPieces(c),info.color);if(s.phase==='playing'&&centerSquares.includes(king)&&!c.isAttacked(king,other(info.color)))s.extra.holding={seat,square:king};
    }
    if(s.mode==='missions'){
      const mission=s.extra.missions[seat];if(c.get(mission.target)?.color===info.color&&c.get(mission.target)?.type===mission.piece)mission.arrived=true;if(capture)mission.captures=Math.min(2,mission.captures+1);if(mission.arrived&&mission.captures===2)finish(s,seat,'Erfüllen der geheimen Mission');
    }
    if(s.phase==='playing'&&!search)checkStandardEnd(s,info.board);
  }
  s.lastEvent=event;s.turn=extraActive(s)[0]||seat;
  if(s.phase==='playing'&&s.plies>=800)finish(s,null,'Zuglimit erreicht.');
}
export function publicExtra(s,seat){
  const {seatHashes,missions,...extra}=s.extra;
  if(s.mode==='missions')extra.mission=missions[seat];if(s.mode==='missions'&&s.phase==='finished')extra.missions=missions;
  return {mode:s.mode,duration:s.duration,phase:s.phase,players:s.players,clocks:s.clocks,turn:s.turn,plies:s.plies,actions:s.actions,ended:s.ended,winner:s.winner,lastEvent:s.lastEvent,extra:{...extra,active:extraActive(s)}};
}
