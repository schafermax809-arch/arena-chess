export const POWERS={
  swap:{name:'Figurentausch',cost:1,cooldown:2,description:'Tausche zwei verschiedene eigene Offiziere.'},
  teleport:{name:'Teleport',cost:2,cooldown:3,description:'Versetze einen eigenen Offizier auf ein freies Feld.'},
  recall:{name:'Wiederkehr',cost:2,cooldown:3,description:'Hole einen geschlagenen Turm, Läufer oder Springer zurück.'},
  advance:{name:'Vorstoß',cost:1,cooldown:2,description:'Ziehe einen Bauern bis zu drei freie Felder vorwärts.'}
};
export const freshPowerSide=()=>({energy:3,charge:0,swap:true,teleport:true,recall:true,advance:true,cooldowns:{swap:0,teleport:0,recall:0,advance:0}});
export const freshPowers=()=>({w:freshPowerSide(),b:freshPowerSide()});
export const readyPower=(side,kind)=>!!side&&!!POWERS[kind]&&side.energy>=POWERS[kind].cost&&(side.cooldowns?side.cooldowns[kind]===0:!!side[kind]);
export function spendPower(side,kind){side.energy-=POWERS[kind].cost;side[kind]=false;if(side.cooldowns)side.cooldowns[kind]=POWERS[kind].cooldown}
export function rechargePower(side){
  if(!side?.cooldowns)return;
  for(const kind of Object.keys(POWERS)){side.cooldowns[kind]=Math.max(0,side.cooldowns[kind]-1);side[kind]=side.cooldowns[kind]===0}
  side.charge=(side.charge||0)+1;if(side.charge===2){side.energy=Math.min(3,side.energy+1);side.charge=0}
}
export const DRAFT_COSTS={q:9,r:5,b:3,n:3};
export const validArmy=army=>Array.isArray(army)&&army.length===7&&army.every(p=>Object.hasOwn(DRAFT_COSTS,p))&&army.reduce((n,p)=>n+DRAFT_COSTS[p],0)<=31;
