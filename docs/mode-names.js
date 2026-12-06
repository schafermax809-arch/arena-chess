export const MODE_NAMES={classic:'Classic',powers:'Power Chess',chaos:'Chaos',draft:'Draft',fog:'Fog of War',teams:'Team Chess',three:'Three Player',four:'Four Player',juggernaut:'Juggernaut',tandem:'Bughouse',atomic:'Atomic',hill:'King of the Hill',shrinking:'Shrinking Arena',realtime:'Realtime Chess',missions:'Secret Missions'};
export const modeName=mode=>MODE_NAMES[mode]||mode;
export const modeSize=mode=>mode==='three'?3:['teams','four','juggernaut','tandem'].includes(mode)?4:2;
