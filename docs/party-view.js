import {PARTY_MODES,isParty,teamMode,teamOf,MARKET_COST,ZONES,sharedMode} from './party-modes.js?v=party-2';
import {partyOptions,partyLabel,canControl} from './party-rules.js?v=party-2';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),names={p:'Bauer',n:'Springer',b:'Läufer',r:'Turm',q:'Dame'};
export function partyHUD(c){
 const s=c.state,m=s.multi;if(!isParty(s.mode))return '';let html=`<div class="party-objective"><strong>${PARTY_MODES[s.mode].label}</strong><p>${esc(PARTY_MODES[s.mode].description)}</p></div>`;
 if(m.scores)html+=`<div class="party-scores" aria-label="${s.mode==='dominion'?'Gebietspunkte':'Jagdpunkte'}">${Object.entries(m.scores).map(([id,score])=>`<div class="seat-${id}"><span>${esc(s.players[id])}</span><b>${score}<small> / 12</small></b></div>`).join('')}</div>`;
 if(s.mode==='bounty'&&m.bounty)html+=`<p class="party-notice">Kopfgeld auf ${partyLabel(s,m.bounty.at)}: +3 Jagdpunkte</p>`;
 if(s.mode==='heist')html+=`<div class="party-flags">${Object.entries(m.flags).map(([team,f])=>`<span><b>${team==='0'?'Rot':'Blau'}</b> ${f.carrier?'getragen auf '+partyLabel(s,f.carrier):f.at===f.home?'an der Basis':'liegt auf '+partyLabel(s,f.at)}</span>`).join('')}</div>`;
 if(sharedMode(s.mode))html+=`<div class="party-turn-order">${['p0','p1','p2','p3'].map(id=>`<span class="${s.turn===id?'active':''}">${esc(s.players[id])}${s.mode==='spellbound'?'<small>'+(Number(id[1])<2?'Kommandant':'Magier')+'</small>':''}</span>`).join('<i>→</i>')}</div>`;
 if(s.mode==='spellbound'&&Number(s.you[1])>=2)html+=`<div class="party-actions" role="group" aria-label="Zauber auswählen">${[['shield','Schutz'],['freeze','Frost'],['portal','Portal'],['pass','Aussetzen']].map(([id,label])=>`<button data-party-action="${id}" aria-pressed="${c.special===id}" ${!c.canPlay?'disabled':''}>${label}</button>`).join('')}</div><p class="party-hint">${c.special==='portal'?'Wähle einen eigenen Offizier und danach ein freies Feld.':c.special==='shield'?'Wähle eine eigene Figur außer dem König.':c.special==='freeze'?'Wähle eine gegnerische Figur außer dem König.':'Wähle einen Zauber, wenn du am Zug bist.'}</p>`;
 if(s.mode==='blackmarket'||s.mode==='infection'){const wallet=s.mode==='blackmarket',available=wallet?m.coins[s.you]:null;html+=`<div class="party-store"><strong>${wallet?available+(available===1?' Münze':' Münzen'):'Deine Reserve'}</strong><div class="party-actions" role="group" aria-label="${wallet?'Figur kaufen':'Reserve einsetzen'}">${Object.entries(names).map(([p,label])=>`<button data-party-piece="${p}" aria-pressed="${c.specialPiece===p}" ${!c.canPlay||(wallet?available<MARKET_COST[p]:!m.reserves[s.you][p])?'disabled':''}><img src="pieces/teams/${['red','blue','gold','green'][Number(s.you[1])]}${p.toUpperCase()}.svg" alt=""><span>${label}<small>${wallet?MARKET_COST[p]+(MARKET_COST[p]===1?' Münze':' Münzen'):m.reserves[s.you][p]+' verfügbar'}</small></span></button>`).join('')}</div><p class="party-hint">${c.specialPiece?'Wähle ein markiertes freies Feld in deiner Startzone.':'Verstärkung einzusetzen verbraucht deinen Zug.'}</p></div>`}
 return html;
}
export function partyTargets(c){if(!isParty(c.state.mode)||!c.special||!c.canPlay)return [];return partyOptions(c.state,c.state.you).filter(a=>a.type===c.special&&(!c.specialPiece||a.piece===c.specialPiece)&&(a.type!=='portal'||a.from===c.selected)).map(a=>a.to)}
export function partyClick(c,where){
 if(!isParty(c.state.mode)||!c.special)return false;if(!c.canPlay)return true;const s=c.state,p=s.multi.board[where];
 if(c.special==='portal'&&p&&teamOf(p.owner)===teamOf(s.you)&&!['k','p'].includes(p.type)){c.selected=where;c.renderBoard();return true}
 const action=partyOptions(s,s.you).find(a=>a.type===c.special&&a.to===where&&(!c.specialPiece||a.piece===c.specialPiece)&&(a.type!=='portal'||a.from===c.selected));
 if(action){c.special=null;c.specialPiece=null;c.selected=null;c.room.command(action)}else c.notify('Wähle ein markiertes Feld.');c.renderBoard();return true;
}
export function partyMark(s,where){
 if(!isParty(s.mode))return {classes:'',html:'',label:''};const m=s.multi,p=m.board[where],hidden=m.fog&&!m.visible.includes(where);if(hidden)return {classes:' party-fog',html:'<span class="party-fog-dot" aria-hidden="true">·</span>',label:''};
 let classes='',html='',label='';
 if(s.mode==='dominion'&&ZONES.includes(where)){classes+=' party-zone';html+='<span class="party-square-symbol" aria-hidden="true">◇</span>';label+=', Gebietspunkt'}
 if(s.mode==='bounty'&&m.bounty?.at===where){classes+=' party-bounty';html+='<span class="party-square-symbol" aria-hidden="true">◎</span>';label+=', Kopfgeldziel'}
 if(p?.shifter){classes+=' party-shifter';html+='<span class="party-square-symbol" aria-hidden="true">◆</span>';label+=', Gestaltwandler'}
 for(const e of m.effects||[])if(e.to===where){classes+=' party-'+e.kind;html+=`<span class="party-square-symbol" aria-hidden="true">${e.kind==='shield'?'⬡':'❄'}</span>`;label+=e.kind==='shield'?', geschützt':', eingefroren'}
 if(s.mode==='heist')for(const[team,f]of Object.entries(m.flags)){if(f.home===where)classes+=' party-base-'+team;if(f.at===where){html+=`<span class="party-relic relic-${team}" aria-hidden="true">⚑</span>`;label+=', Relikt '+(team==='0'?'Rot':'Blau')}}
 return {classes,html,label};
}
export function draftPanel(s,blocked){
 if(s.mode!=='teamdraft'||!s.lobby)return '';const id=s.you,partner='p'+((Number(id[1])+2)%4),armies=s.multi.armies,cost=a=>a.reduce((n,p)=>n+(MARKET_COST[p]||0),0),spent=cost(armies[id])+cost(armies[partner]);
 return `<section class="party-draft"><h2>Deine Armee</h2><p>Gemeinsames Teambudget: <strong>${spent} / 62 Punkte</strong>. Dein Partner verwendet ${cost(armies[partner])} Punkte.</p><div class="party-army-slots">${armies[id].map((p,i)=>`<label>Platz ${i+1}<select data-party-draft-slot="${i}" ${blocked?'disabled':''}>${[['-','Leer',0],['n','Springer',3],['b','Läufer',3],['r','Turm',5],['q','Dame',9]].map(([v,n,cost])=>`<option value="${v}" ${v===p?'selected':''}>${n} (${cost})</option>`).join('')}</select></label>`).join('')}</div><button class="subtle-button" data-party-save-army ${blocked?'disabled':''}>Armee speichern</button></section>`;
}
