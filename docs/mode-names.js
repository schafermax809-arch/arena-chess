import {PARTY_MODES} from './party-modes.js?v=party-2';
export const MODE_NAMES={classic:'Classic',powers:'Power Chess',chaos:'Chaos',draft:'Draft',fog:'Fog of War',teams:'Team Chess',three:'Three Player',four:'Four Player',juggernaut:'Juggernaut',tandem:'Bughouse',atomic:'Atomic',hill:'King of the Hill',shrinking:'Shrinking Arena',realtime:'Realtime Chess',missions:'Secret Missions',...Object.fromEntries(Object.entries(PARTY_MODES).map(([id,m])=>[id,m.label]))};
export const modeName=mode=>MODE_NAMES[mode]||mode;
export const modeSize=mode=>mode==='three'?3:['teams','four','juggernaut','tandem',...Object.keys(PARTY_MODES)].includes(mode)?4:2;
