import {MODE_NAMES} from './mode-names.js';
const modes=Object.fromEntries(['classic','powers','chaos','draft','fog'].map(id=>[id,MODE_NAMES[id]]));
let filter='all',previewMode;
function filterCards(){document.querySelector('#home-view').dataset.filter=filter;for(const card of document.querySelectorAll('#mode-cards .mode-card,#multiplayer-menu .multi-mode-card,#extra-menu .extra-mode-card'))card.hidden=filter!=='all'&&(filter==='duel'?!(card.dataset.lobbyMode||card.dataset.players==='2'):!!(card.dataset.lobbyMode||card.dataset.players==='2'))}
function selectFilter(value){filter=value;for(const button of document.querySelectorAll('[data-catalog-filter]'))button.setAttribute('aria-pressed',String(button.dataset.catalogFilter===filter));filterCards()}
export function updateHomeScreen(mode){
  document.querySelector('#home-view').dataset.preview=mode;
  for(const button of document.querySelectorAll('[data-preview-mode]'))button.setAttribute('aria-pressed',String(button.dataset.previewMode===mode));
  const preview=document.querySelector('#home-preview');
  if(previewMode!==mode){previewMode=mode;preview.innerHTML=`<div class="preview-orbit"></div><div class="preview-platform"><div class="preview-checkers">${Array.from({length:64},(_,i)=>`<i class="${(Math.floor(i/8)+i)%2?'dark':''}${[28,36].includes(i)?' trail':''}"></i>`).join('')}</div>${mode==='chaos'?'<span class="preview-gate gate-a"></span><span class="preview-gate gate-b"></span>':''}<span class="preview-edge"></span></div><img class="preview-figure primary-figure" src="pieces/w${mode==='draft'?'Q':mode==='fog'?'B':'N'}.svg" alt=""><img class="preview-figure secondary-figure" src="pieces/bK.svg" alt="">${mode==='powers'?'<span class="preview-spark spark-one">◇</span><span class="preview-spark spark-two">◇</span>':''}<div class="preview-caption"><span class="preview-dot"></span>${modes[mode]}</div>`}
  filterCards();
}
export function initHomeScreen(onSelect){
  document.querySelector('#home-quick-modes').innerHTML=Object.entries(modes).map(([id,name])=>`<button data-preview-mode="${id}" aria-pressed="false">${name}</button>`).join('');
  for(const button of document.querySelectorAll('[data-preview-mode]'))button.onclick=()=>onSelect(button.dataset.previewMode);
  for(const button of document.querySelectorAll('[data-catalog-filter]'))button.onclick=()=>selectFilter(button.dataset.catalogFilter);
  document.querySelector('#choose-mode').addEventListener('click',()=>selectFilter('all'));
}
