import {isMulti} from './multiplayer-rules.js?v=review-1';
import {armyColor,seatName} from './multiplayer-colors.js?v=party-2';
import {isExtra,extraSeatLabel,extraSeat} from './extra-rules.js';
import {BOT_LEVELS} from './bot-config.js';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function seatLabel(mode,id){return isMulti(mode)?seatName(mode,id):isExtra(mode)?extraSeatLabel(mode,id):id==='w'?'Weiß':'Schwarz'}
export function seatPicker(s,blocked){
 const request=s.seatRequest,disabled=blocked||!!s.roomVote||!!request||!s.lobby,colors={red:'#bd706a',blue:'#6896bf',gold:'#b89b50',green:'#709b80',w:'#b0b6a2',b:'#596859'};
 let html='<section class="seat-picker" aria-label="Teams und Plätze"><h3>Teams und Plätze</h3><p>Dein Platz bestimmt Team, Rolle und Aufstellung.</p>';
 if(request){const from=esc(s.players[request.from]),to=esc(s.players[request.to]);html+=`<div class="seat-request" role="status"><strong>${from} möchte mit ${to} tauschen.</strong><p>${esc(seatLabel(s.mode,request.from))} ↔ ${esc(seatLabel(s.mode,request.to))}</p>${s.you===request.to?`<button class="primary" data-seat-reply="yes" ${blocked?'disabled':''}>Tausch annehmen</button><button class="subtle-button" data-seat-reply="no" ${blocked?'disabled':''}>Ablehnen</button>`:s.you===request.from?`<button class="subtle-button" data-seat-reply="no" ${blocked?'disabled':''}>Anfrage zurückziehen</button>`:'<span>Warte auf die Zustimmung.</span>'}</div>`}
 html+='<div class="seat-grid">';
 for(const[id,name]of Object.entries(s.players)){
  const bot=s.bots?.[id],self=id===s.you,color=isMulti(s.mode)?armyColor(s.mode,id):isExtra(s.mode)?s.mode==='tandem'?extraSeat(s.mode,id).team:extraSeat(s.mode,id).color:id;
  html+=`<article class="seat-card ${self?'own-seat':''}" style="--seat-color:${colors[color]||colors.w}"><div class="seat-card-heading"><strong>${esc(seatLabel(s.mode,id))}</strong>${self?'<span>Dein Platz</span>':''}</div><div class="seat-occupant">${esc(name||'Platz frei')}${bot?' <small>Bot</small>':''}</div>${name&&!bot?`<span class="seat-ready ${(s.roomReady||[]).includes(id)?'ready':''}">${(s.roomReady||[]).includes(id)?'Bereit':'Wartet'}</span>`:''}${!self?`<button class="subtle-button" data-seat-choice="${id}" ${disabled?'disabled':''}>${name?bot?'Mit Bot tauschen':'Tausch anfragen':'Platz nehmen'}</button>`:''}${bot?`<div class="room-bot-controls"><select class="field" aria-label="Schwierigkeit für ${esc(seatLabel(s.mode,id))}" data-bot-level="${id}" ${disabled?'disabled':''}>${Object.entries(BOT_LEVELS).map(([level,b])=>`<option value="${level}" ${bot.level===level?'selected':''}>${b.name}</option>`).join('')}</select><button class="room-bot-remove" data-bot-remove="${id}" aria-label="Bot auf ${esc(seatLabel(s.mode,id))} entfernen" ${disabled?'disabled':''}>×</button></div>`:!name?`<button class="subtle-button" data-bot-add="${id}" ${disabled?'disabled':''}>Bot hinzufügen</button>`:''}</article>`;
 }return html+'</div></section>';
}
