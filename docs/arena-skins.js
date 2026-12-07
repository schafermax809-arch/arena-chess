import {teamMode,sharedMode,isParty} from './party-modes.js?v=party-2';
import {hexRotate} from './hex-rules.js';
const cross='M211-3H789V211H1003V789H789V1003H211V789H-3V211H211Z';
const rect='<rect x="-9" y="-9" width="1018" height="1018" rx="8"/>';
const corners=(length=70)=>`M-12 ${length}V-12H${length}M${1000-length} -12H1012V${length}M1012 ${1000-length}V1012H${1000-length}M${length} 1012H-12V${1000-length}`;
const diamond=(x,y,n=9)=>`<path d="M${x} ${y-n}l${n} ${n}-${n} ${n}-${n}-${n}Z"/>`;
const gems=(color,y=-13)=>`<g class="arena-gems" fill="${color}">${[452,500,548].map(x=>diamond(x,y,7)).join('')}</g>`;
const ticks=()=>Array.from({length:33},(_,i)=>{const a=i*31.25,n=i%4===0?12:5;return `<path d="M${a} -10v-${n}M${a} 1010v${n}"/>`}).join('');
const compass=(x,y,color)=>`<g transform="translate(${x} ${y})" stroke="${color}" fill="none"><circle r="54" opacity=".18"/><circle r="39" opacity=".3"/><path d="M-64 0H64M0-64V64" opacity=".3"/><path d="m0-31 16 31L0 31-16 0Z" opacity=".5"/></g>`;
const herald=(x,y,color,type='diamond')=>`<g transform="translate(${x} ${y})" fill="none" stroke="${color}" stroke-width="2"><path d="M0-48 38-26V22L0 47-38 22V-26Z" opacity=".16"/><path d="M-22-12V15L0 29 22 15V-12L0-27Z" opacity=".5"/>${type==='crown'?'<path d="m-15-2 6 8 9-17 9 17 6-8-3 20h-24Z"/>':'<path d="m0-17 12 17L0 17-12 0Z"/>'}</g>`;
const art={
  classic:()=>`<g fill="none" stroke="#796343" stroke-width="3">${rect}<path d="${corners(42)}" stroke-width="7"/></g><g stroke="#e1cba0" stroke-width="1" opacity=".7"><path d="M-15 140V860M1015 140V860"/></g>`,
  powers:()=>`<g fill="none" stroke="#a48cc9" stroke-width="3">${rect}<rect x="-16" y="-16" width="1032" height="1032" rx="13" opacity=".3"/><path d="${corners(110)}" stroke-width="5"/><path d="M-12 240h-17v180h17M1012 580h17v180h-17" opacity=".6"/></g>${gems('#bd9af0')}<g fill="#d5b6ff">${[80,920].map(x=>diamond(x,-12,5)+diamond(x,1012,5)).join('')}</g>`,
  chaos:()=>`<g fill="none" stroke="#4b9da7" stroke-width="3">${rect}<path d="M-14 200V70Q-14-14 70-14H220M780 1014h150q84 0 84-84V780" stroke-width="6"/><path d="M1014 220V70q0-84-84-84H780M220 1014H70q-84 0-84-84V780" stroke="#c9965d" stroke-width="5"/><path class="arena-orbit" d="M-20 440v120M1020 440v120" stroke-width="5" stroke-dasharray="12 12"/></g><g fill="#66bfc7">${diamond(-14,110,7)}</g><g fill="#d9aa6e">${diamond(1014,890,7)}</g>`,
  draft:()=>`<g fill="none" stroke="#a28a56" stroke-width="2">${rect}<path d="${corners(70)}" stroke-width="4"/><g opacity=".7">${ticks()}</g><path d="M-17 0V1000M1017 0V1000" opacity=".35"/></g><g fill="#b4995f">${[140,500,860].map(x=>diamond(x,-12,4)).join('')}</g>`,
  fog:()=>`<g fill="none" stroke="#729c89" stroke-width="2">${rect}<path d="${corners(80)}" stroke-width="4" opacity=".55"/><path d="M-14 80Q-40 500-14 920M1014 80q26 420 0 840" opacity=".4"/></g><g fill="#b4d7bb" opacity=".3">${[140,860].map(y=>diamond(-12,y,5)+diamond(1012,y,5)).join('')}</g>`,
  teams:()=>`<path d="${cross}" fill="#e2e8e4" stroke="#a1b0aa" stroke-width="6"/>${herald(98,98,'#cb7771')}${herald(902,902,'#cb7771')}${herald(902,98,'#659bc9')}${herald(98,902,'#659bc9')}<g fill="none" stroke-width="7" stroke-linecap="square"><path d="M260 9H740M260 991H740" stroke="#c9837d"/><path d="M9 260V740M991 260V740" stroke="#7aa6ca"/></g>`,
  three:()=>`<path d="M280 98H720L954 500 720 902H280L46 500Z" fill="#dce6d6" stroke="#718f78" stroke-width="4"/><path d="M264 75H736L980 500 736 925H264L20 500Z" fill="none" stroke="#ae995b" stroke-width="2" opacity=".6"/><path d="M281 98H719M953 500 719 901M281 901 47 500" fill="none" stroke="#d7ce9d" stroke-width="5" opacity=".7"/>${herald(500,947,'#cf7e72')}${herald(94,267,'#76a3cb')}${herald(906,267,'#c7aa5d')}`,
  four:()=>`<path d="${cross}" fill="#d5dfe6" stroke="#6e899f" stroke-width="6"/>${compass(100,100,'#bba65d')}${compass(900,100,'#70a6bf')}${compass(100,900,'#c77d76')}${compass(900,900,'#72b092')}<g stroke="#9db6c6" stroke-width="3" opacity=".6"><path d="M225 10v200H10M775 10v200h215M10 790h215v200M990 790H775v200" fill="none"/></g>`,
  juggernaut:()=>`<path d="${cross}" fill="#dbc6b8" stroke="#9b655d" stroke-width="8"/>${herald(100,900,'#c88a5e','crown')}${herald(900,900,'#c88a5e','crown')}<g fill="none" stroke="#ae6b61" stroke-width="3"><path d="m50 140 30-45 30 45 30-45 30 45M830 140l30-45 30 45 30-45 30 45" opacity=".4"/><path d="M245 989H755" stroke="#d17463" stroke-width="8"/></g><g class="arena-boss-lives" fill="#d6a564">${[75,110,145].map((x,i)=>`<g class="arena-life arena-life-${i+1}">${diamond(x,55,9)}</g>`).join('')}</g><g class="arena-embers" fill="#d4a078" opacity=".4"><circle cx="80" cy="180" r="3"/><circle cx="925" cy="170" r="3"/><circle cx="155" cy="850" r="2"/><circle cx="860" cy="930" r="2"/></g>`
};
/** This only decorates a committed board; it never changes positions or legal moves. */
export function applyArenaSkin(board,mode,{rotation=0,hp=3,energy=3}={}){
  const view=board.closest('#game-view,#multiplayer-view');if(view)view.dataset.arena=mode;
  board.dataset.arena=mode;board.dataset.bossHp=String(hp);
  const duel=board.id==='board',parent=duel?board.parentElement:board;
  let decoration=parent.querySelector(':scope > .arena-decoration');
  if(!decoration){decoration=document.createElement('div');decoration.className='arena-decoration';decoration.setAttribute('aria-hidden','true');parent.append(decoration)}
  const hex=board.classList.contains('hex-board'),artMode=isParty(mode)?sharedMode(mode)?'powers':teamMode(mode)?'teams':'four':mode==='three'&&!hex?'four':mode;
  const key=`${artMode}:${rotation}`;if(decoration.dataset.key!==key){decoration.dataset.key=key;const angle=hex?rotation*120:-rotation*90;decoration.innerHTML=`<svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><g transform="rotate(${duel?0:angle} 500 500)">${(art[artMode]||art.classic)()}</g></svg>`}
  decoration.dataset.bossHp=String(hp);
  decoration.dataset.energy=String(energy);
}
export function arenaCamp(mode,x,y){
  const owner=y>=11?0:x<=2?1:y<=2?2:x>=11?3:null;if(owner===null)return '';
  const color=teamMode(mode)?(owner%2===0?'red':'blue'):mode==='juggernaut'?(owner===0?'red':'blue'):['red','blue','gold','green'][owner];return ` arena-camp arena-camp-${color}`;
}
export function hexCamp(q,r){for(let seat=0;seat<3;seat++){const [a,b]=hexRotate(q,r,3-seat);if(b>=5&&a>=-7&&a<=1)return ` arena-camp arena-camp-${['red','blue','gold'][seat]}`}return ''}
