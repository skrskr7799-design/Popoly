import type {GameState} from '../domain/types';
import {regulatoryPowerRestricted} from './regulatoryInfluence';
import {sovereignDistributionRestricted,AURELIA_ID} from './sovereignCapital';
import {STATE_BUDGET} from './stateContracts';
import {confidentialityRisk,protectionActive} from './strategicIntelligence';

/** Derived from existing public/own ledgers. No new authority, cash, scores or
 * access to hidden actor balances, intentions or prices. */
export function powerPosition(s:GameState){
 const p=s.stateProcurement,d=p?.decision,t=s.sovereignCapital,policy=s.politicalInfluence?.resolution,intel=s.strategicIntelligence;
 const c=s.operatingCompanies.find(c=>c.organizationId==='nodeworks');
 const votes=s.ownership.find(o=>o.companyId==='nodeworks'&&o.ownerId===s.holding.organizationId)?.votingShares??0;
 const fund=s.ownership.find(o=>o.companyId==='nodeworks'&&o.ownerId===AURELIA_ID)?.votingShares??0;
 const spent=p?.observations.reduce((sum,o)=>sum+o.paidCents,0)??0;
 const checked=intel?.forecasts.filter(f=>f.resolution)??[];
 return {access:s.holding.institutionalAccess,reviewRestricted:regulatoryPowerRestricted(s),dividendRestricted:sovereignDistributionRestricted(s),
  votingFraction:c?votes/c.issuedShares:0,aureliaFraction:c?fund/c.issuedShares:0,
  publicContract:d?.outcome==='awarded'?(p?.completedQuarter===undefined?'active':'completed'):d?'not-awarded':'pending',
  publicPaidCents:spent,publicRemainingCents:p?STATE_BUDGET-spent:0,publicKept:p?.observations.filter(o=>o.kept).length??0,publicObserved:p?.observations.length??0,
  sovereignKept:t?.observations.filter(o=>o.kept).length??0,sovereignObserved:t?.observations.length??0,
  sharedReleasedMW:policy?.releasedMW??0,policyOutcome:policy?.outcome,
  forecastChecked:checked.length,forecastMatched:checked.filter(f=>f.resolution?.matched).length,
  exposure:confidentialityRisk(s),protected:protectionActive(s),pressureCount:intel?.exposures.filter(e=>e.pressureApplied).length??0};
}
