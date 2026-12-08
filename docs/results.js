import {modeName} from './mode-names.js?v=party-2';
import {openReplay} from './replay.js?v=review-1';
import {teamMode} from './party-modes.js?v=party-2';
import {renderRematch} from './match-tools.js?v=party-2';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function matchOutcome(s){
  if(!s)return null;
  if(s.phase!=='finished')return s.phase==='playing'&&s.multi&&!s.multi.alive[s.you]?{kind:'eliminated',label:'AUSGESCHIEDEN',title:'Deine Armee ist ausgeschieden',reason:'Die übrigen Armeen spielen weiter.',winners:[]}:null;
  if(s.winner===null||s.winner===undefined)return {kind:'draw',label:'REMIS',title:'Unentschieden',reason:s.ended,winners:[]};
  const ids=Object.keys(s.players),team=teamMode(s.mode)||s.mode==='juggernaut'||s.mode==='tandem';
  const winners=ids.filter(id=>teamMode(s.mode)?s.winner==='team'+(Number(id[1])%2):s.mode==='juggernaut'?s.winner==='raiders'?id!=='p0':id==='p0':s.mode==='tandem'?s.winner===(['p0','p3'].includes(id)?'red':'blue'):id===s.winner);
  const won=!s.you||winners.includes(s.you),title=!s.you?`${s.players[s.winner]||'Eine Seite'} gewinnt` :won?team?'Dein Team gewinnt!':'Du hast gewonnen!':team?'Dein Team verliert':'Du hast verloren';
  return {kind:won?'victory':'defeat',label:won?'SIEG':'NIEDERLAGE',title,reason:s.ended,winners};
}
const icons={
 victory:'<path d="M22 18h28v17a14 14 0 0 1-28 0Z"/><path d="M22 22H12v7c0 8 5 12 13 12m25-19h10v7c0 8-5 12-13 12M36 49v10m-11 0h22M25 64h22"/><path d="m36 24 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2-4.5-4.4 6.2-.9Z"/>',
 defeat:'<path d="M36 10v12m-5-7h10M25 60h22M22 65h28M28 52h16l-3-13c11-10 4-17-5-17s-16 7-5 17Z"/><path d="M14 59 58 15"/>',
 draw:'<path d="M17 29h38M17 43h38"/><circle cx="36" cy="36" r="27"/>',
 eliminated:'<path d="m23 23 26 26m0-26L23 49"/><circle cx="36" cy="36" r="27"/>'
};
const emblem=kind=>`<span class="result-emblem" aria-hidden="true"><svg viewBox="0 0 72 72" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${icons[kind]}</svg></span>`;
export class MatchResults{
  constructor({view,anchor,openModal,closeModal,onRematch,onLobby}){
    Object.assign(this,{view,openModal,closeModal,onRematch,onLobby});this.banner=document.createElement('section');this.banner.className='match-result-banner';this.banner.hidden=true;this.banner.setAttribute('role','status');this.banner.setAttribute('aria-live','polite');anchor.before(this.banner);this.shownKey=null;this.timer=null;
  }
  ownsModal(){return document.querySelector(`[data-result-for="${this.view.id}"]`)}
  hide(){clearTimeout(this.timer);this.timer=null;this.pendingKey=null;if(this.ownsModal())this.closeModal()}
  reset(){this.hide();this.shownKey=null;this.bannerKey=null;this.banner.hidden=true;delete this.view.dataset.matchOutcome;for(const row of this.view.querySelectorAll('.match-winner'))row.classList.remove('match-winner')}
  update(state,room){
    this.state=state;this.room=room;const outcome=matchOutcome(state);this.outcome=outcome;
    if(!outcome){this.reset();return}
    this.view.dataset.matchOutcome=outcome.kind;this.banner.hidden=false;
    const key=JSON.stringify([state.room,state.round,outcome.kind,outcome.title,state.ended,state.replay?.frames.length]);
    if(this.bannerKey!==key){this.bannerKey=key;this.banner.dataset.outcome=outcome.kind;this.banner.innerHTML=`${emblem(outcome.kind)}<div><span class="result-label">${outcome.label}</span><strong>${esc(outcome.title)}</strong><p>${esc(outcome.reason)}</p></div>${state.phase==='finished'?'<button type="button" class="subtle-button" data-result-details>Ergebnis ansehen</button>':''}${state.replay?'<button type="button" class="subtle-button" data-result-replay>Partie nachspielen</button>':''}`;this.banner.querySelector('[data-result-details]')?.addEventListener('click',()=>this.show(key));this.banner.querySelector('[data-result-replay]')?.addEventListener('click',()=>openReplay(this.state,this.openModal))}
    for(const row of this.view.querySelectorAll('[data-result-seat]'))row.classList.toggle('match-winner',outcome.winners.includes(row.dataset.resultSeat));
    if(this.ownsModal())this.renderRematch();
    if(state.phase==='finished'&&!this.view.hidden&&this.shownKey!==key&&this.pendingKey!==key){this.pendingKey=key;this.timer=setTimeout(()=>{this.pendingKey=null;if(!this.view.hidden&&this.outcome&&this.state.phase==='finished')this.show(key)},450)}
  }
  show(key){
    clearTimeout(this.timer);this.pendingKey=null;this.shownKey=key;const o=this.outcome;if(!o)return;
    const confetti=o.kind==='victory'?`<div class="result-confetti" aria-hidden="true">${Array.from({length:24},(_,i)=>`<i style="--i:${i};--x:${(i*37)%100}%;--drift:${(i%2?1:-1)*(12+i%7*9)}px;--delay:${i%6*.07}s"></i>`).join('')}</div>`:'';
    this.openModal(`<section class="match-result-card" data-result-for="${this.view.id}" data-outcome="${o.kind}">${confetti}<div class="result-halo" aria-hidden="true"></div>${emblem(o.kind)}<p class="result-label">${esc(modeName(this.state.mode))} <span aria-hidden="true">/</span> ${o.label}</p><h2 id="match-result-title">${esc(o.title)}</h2><p class="result-reason">${esc(o.reason)}</p>${this.room?'<div class="rematch-panel" data-result-rematch></div>':'<button class="primary" data-result-local-rematch>Rematch</button>'}<button class="text-button" data-result-review>Brett ansehen</button></section>`);
    const card=this.ownsModal();card.querySelector('[data-result-review]').onclick=()=>this.closeModal();if(this.state.replay){card.querySelector('[data-result-review]').insertAdjacentHTML('beforebegin','<button class="primary" data-result-replay>Partie nachspielen</button>');card.querySelector('[data-result-replay]').onclick=()=>openReplay(this.state,this.openModal)}card.querySelector('[data-result-local-rematch]')?.addEventListener('click',()=>this.onRematch());if(this.room&&this.onLobby){card.querySelector('[data-result-review]').insertAdjacentHTML('beforebegin','<button class="subtle-button result-lobby-button" data-result-lobby>Modus wechseln</button>');card.querySelector('[data-result-lobby]').onclick=()=>{this.closeModal();this.onLobby()}}this.renderRematch();
  }
  renderRematch(){const panel=this.ownsModal()?.querySelector('[data-result-rematch]');if(panel&&this.room)renderRematch(panel,this.state,this.room)}
}
