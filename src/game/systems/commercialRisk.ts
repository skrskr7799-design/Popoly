import type {GameState} from '../domain/types';
import {eventInt} from './eventSeed';

/** Public evidence from the preceding four resolved quarters. No private actor
 * scores in the forecast; the actual draw remains a settlement-only value. */
export function counterRisk(state:GameState,round:1|2,quarter=state.quarter){
 const recent=(state.characterMemory??[]).filter(m=>m.characterId==='daniel-crow'&&m.quarter<quarter&&m.quarter>=quarter-4);
 const setbacks=recent.filter(m=>m.kind==='sla-breach'||m.kind==='service-shortfall').length;
 const kept=recent.filter(m=>m.kind==='service-kept').length;
 // Only settled flexible-service promises, distinct from the fixed SLA log.
 const promises=state.reputationMemoryVersion===1?(state.strategicAlliance?.agreement?.observations??[]).filter(o=>o.quarter<quarter&&o.quarter>=quarter-4):[];
 const promisesKept=promises.filter(o=>o.kept).length,promisesBroken=promises.length-promisesKept;
 const adjustment=Math.max(-10,Math.min(10,promisesBroken*10-promisesKept*3));
 const rejectionPercent=Math.min(80,Math.max(10,(round===1?25:45)+setbacks*10-kept*5+adjustment));
 return {rejectionPercent,setbacks,kept,maximumRedirectMW:1,...(state.reputationMemoryVersion===1?{promisesKept,promisesBroken}:{})};
}
export function counterRefused(state:GameState,round:1|2,quarter=state.quarter){
 return eventInt(state.seed,quarter,'exclusive-response-v1','asterion-round-'+round,0,99)<counterRisk(state,round,quarter).rejectionPercent;
}
