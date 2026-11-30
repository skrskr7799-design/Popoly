import type {GameState} from '../domain/types';

/** Inspection terms derive solely from settled, observed compliance decisions.
 * No private relationship score, free waiver, or additional mutable trust ledger. */
export function inspectionContext(state:GameState){
 if(state.eventRulesVersion!==1)return undefined;
 const history=state.dilemmaHistory??[];
 const incident=history.find(r=>r.family==='substation-outage'&&r.choiceId==='wait'&&r.quarter===state.quarter-1);
 if(!incident?.outage)return undefined;
 const recent=history.filter(r=>r.family==='grid-inspection'&&r.quarter<state.quarter&&r.quarter>=state.quarter-12);
 const repaired=recent.filter(r=>r.choiceId==='repair').length;
 const deferred=recent.filter(r=>r.choiceId==='defer').length;
 const severe=incident.outage.weeks>=5;
 // Later completed corrective work can rebuild standing, never erase earlier records.
 let unresolved=deferred;
 if(state.reputationMemoryVersion===1){unresolved=0;for(const row of recent){if(row.choiceId==='defer')unresolved++;else if(row.choiceId==='repair')unresolved=Math.max(0,unresolved-1);}}
 const standing=unresolved>0?'strained':repaired>0?'established':'unproven';
 const tuned=state.outageBalanceVersion===1;
 const penaltyBps=tuned?(severe?(unresolved>0?200:150):unresolved>0?150:repaired>0?50:100):(severe?(unresolved>0?150:100):unresolved>0?100:repaired>0?25:50);
 const durationQuarters=tuned?(severe||unresolved>0?3:2):1;
 return {standing,severe,repaired,deferred,...(state.reputationMemoryVersion===1?{unresolved}:{}),penaltyBps,durationQuarters,incidentWeeks:incident.outage.weeks} as const;
}

/** Continuing technical restrictions after a recorded deferral. No permanent capacity mutation. */
export function deferredInspectionPenalty(state:GameState):number{
 if(state.outageBalanceVersion!==1)return 0;
 let penalty=0;
 for(const row of state.dilemmaHistory??[]){
  if(row.family!=='grid-inspection'||row.choiceId!=='defer'||row.quarter>=state.quarter||state.quarter-row.quarter>=3)continue;
  const terms=inspectionContext({...state,quarter:row.quarter});
  if(terms&&state.quarter-row.quarter<terms.durationQuarters)penalty=Math.max(penalty,terms.penaltyBps/10000);
 }
 return penalty;
}
