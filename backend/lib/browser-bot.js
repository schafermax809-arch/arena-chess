import {chooseBotAction} from './bots.js';
self.onmessage=e=>{const {id,state,seat}=e.data;try{self.postMessage({id,action:chooseBotAction(state,seat,state.serverNow)})}catch(error){self.postMessage({id,error:String(error.message||error)})}};
