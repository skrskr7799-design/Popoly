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
 const standing=deferred>0?'strained':repaired>0?'established':'unproven';
 const penaltyBps=severe?(deferred>0?150:100):deferred>0?100:repaired>0?25:50;
 return {standing,severe,repaired,deferred,penaltyBps,incidentWeeks:incident.outage.weeks} as const;
}
