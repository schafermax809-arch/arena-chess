import {POWERS,readyPower,DRAFT_COSTS} from './abilities.js';
import {pieceSVG,NAMES} from './game.js?v=online-2';
// A read-only view of the server's visible cells. It contains no hidden position.
export class FogBoard{
  constructor(state){this.state=state}
  get(square){const p=this.state.fog.pieces[square];return p?{...p,square}:undefined}
  board(){return Array.from({length:8},(_,r)=>[...'abcdefgh'].map(f=>this.get(f+(8-r))||null))}
  turn(){return this.state.turn}
  isCheck(){return this.state.fog.check}
  moves({verbose=false}={}){return verbose?this.state.fog.legalMoves:this.state.fog.legalMoves.map(m=>m.from+m.to)}
}
const glyphs={swap:'<path d="M4 8h16l-4-4M20 16H4l4 4"/>',teleport:'<path d="m12 2 8 10-8 10L4 12Z"/><circle cx="12" cy="12" r="3"/>',recall:'<path d="M19 9a8 8 0 1 0 0 8M19 3v6h-6"/><path d="M12 9v8m-4-4h8"/>',advance:'<path d="m5 11 7-7 7 7m-14 8 7-7 7 7"/>'};
export function powerControls(side,{active,disabled,inCheck,noRecall}){
  const modern=!!side.cooldowns;
  return `<div class="energy-meter"><span>Energie</span><div aria-label="${side.energy} von 3 Energiepunkten">${[1,2,3].map(n=>`<i class="${n<=side.energy?'charged':''}"></i>`).join('')}</div></div>${modern?`<div class="power-recharge"><span class="charge-track" aria-hidden="true"><i class="${side.charge?'filled':''}"></i><i></i></span><span>+1 Energie nach ${2-(side.charge||0)} normalen ${side.charge?'Zug':'Zügen'}</span></div>`:''}<div class="power-grid">${Object.entries(POWERS).filter(([id])=>modern||id!=='advance').map(([id,p])=>{
    const cooldown=side.cooldowns?.[id]||0,available=id!=='recall'||!noRecall;
    const reason=inCheck?'Im Schach gesperrt':cooldown?`Noch ${cooldown} normale ${cooldown===1?'Zug':'Züge'}`:!modern&&!side[id]?'Bereits genutzt':side.energy<p.cost?'Zu wenig Energie':!available?'Kein Offizier verloren':active===id?'Ausgewählt':'Bereit';
    return `<button class="power-card ${active===id?'engaged':''}" data-ability="${id}" ${disabled||inCheck||!readyPower(side,id)||!available?'disabled':''} aria-pressed="${active===id}"><span class="power-card-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyphs[id]}</svg></span><span class="power-card-cost">${p.cost} E</span><strong>${p.name}</strong><span class="power-card-desc">${p.description}</span><span class="power-card-state">${reason}</span></button>`;
  }).join('')}</div><p class="power-caption">Jede Fähigkeit kostet einen Zug.${modern?' Normale Züge laden Energie auf und verkürzen die Abklingzeit.':''}</p>${active?`<div class="power-aim" role="status"><span>${active==='swap'?'Wähle zwei verschiedene eigene Offiziere.':active==='teleport'?'Wähle einen Offizier und ein markiertes Zielfeld.':active==='advance'?'Wähle einen Bauern und ein markiertes Zielfeld.':'Wähle ein markiertes Feld deiner ersten zwei Reihen.'}</span><button class="text-button" id="cancel-power">Abbrechen</button></div>`:''}`;
}
export function draftControls(army,color,{locked,canChoose,otherReady}){
  const budget=31-army.reduce((n,p)=>n+DRAFT_COSTS[p],0);
  if(locked)return `<div class="draft-ready"><span aria-hidden="true">✓</span><strong>Deine Armee steht</strong><p>${otherReady?'Beide Armeen sind bereit.':'Die Partie startet, sobald dein Gegenüber seine Armee bestätigt.'}</p></div><div class="draft-lineup">${army.map(p=>pieceSVG(p,color)).join('')}</div>`;
  return `<div class="draft-budget"><span>${army.length} / 7 Offiziere</span><strong>${budget} Punkte</strong></div><p class="draft-instructions">Wähle deine sieben Offiziere. Deine Auswahl bleibt bis zum Start geheim.</p><div class="draft-lineup">${Array.from({length:8},(_,i)=>i===4?pieceSVG('k',color):army[i<4?i:i-1]?pieceSVG(army[i<4?i:i-1],color):'<span class="draft-empty" aria-hidden="true">·</span>').join('')}</div><div class="draft-pieces">${Object.entries(DRAFT_COSTS).map(([p,cost])=>`<button class="draft-piece" data-online-pick="${p}" aria-label="${NAMES[p]} für ${cost} Punkte" ${!canChoose||army.length===7||budget-cost<(6-army.length)*3?'disabled':''}>${pieceSVG(p,color)}<span>${cost} Pkt.</span></button>`).join('')}</div><div class="draft-edit"><button class="text-button" id="online-draft-standard" ${!canChoose?'disabled':''}>Standardarmee</button><button class="text-button" id="online-draft-undo" ${!canChoose||!army.length?'disabled':''}>Zurück</button></div><button class="primary" id="online-draft-lock" ${!canChoose||army.length!==7?'disabled':''}>Armee bestätigen</button><p class="draft-instructions">Die Spieluhr startet erst, wenn beide Armeen bestätigt sind.</p>`;
}
