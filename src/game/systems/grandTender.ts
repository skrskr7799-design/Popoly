import type {GameState} from '../domain/types';
import {calculateEffectiveCapacityMW} from './economy';
import {clearObligations} from './shareholderAssembly';
import {hasVotingControl} from './corporateOwnership';

/** Published experimental request for proposal, not an allocated contract. */
export const GRAND_TERMS={volumeMW:4,ceilingCents:44_000_000,minReliability:.98,minReputation:65,minInstitutionalAccess:50,minReserveCents:50_000_000,bidQuarter:7,decisionQuarter:8,serviceQuarters:4} as const;
export type GrandPhase='buildup'|'preparation'|'bidding'|'decision'|'closed';
export function grandTenderBrief(s:GameState){
 if(s.grandTenderVersion!==1)return undefined;
 const c=s.operatingCompanies.find(c=>c.organizationId==='nodeworks'),o=s.organizations.find(o=>o.id==='nodeworks');
 if(!c||!o)return undefined;
 const t=GRAND_TERMS,q=s.quarter;
 const phase:GrandPhase=q<4?'buildup':q<7?'preparation':q===7?'bidding':q===8?'decision':'closed';
 const spareMW=Math.max(0,calculateEffectiveCapacityMW(c)-c.contracts.filter(c=>c.flexibility==='contracted').reduce((n,c)=>n+c.workloadMW,0));
 const operational=(c.status??'operating')==='operating'&&hasVotingControl(s)&&clearObligations(s,'nodeworks');
 const checks=[
  {id:'capacity',actual:spareMW,target:t.volumeMW,met:spareMW+1e-8>=t.volumeMW},
  {id:'reliability',actual:c.capacity.reliability,target:t.minReliability,met:c.capacity.reliability>=t.minReliability},
  {id:'reputation',actual:o.reputation,target:t.minReputation,met:o.reputation>=t.minReputation},
  {id:'institutional',actual:s.holding.institutionalAccess,target:t.minInstitutionalAccess,met:s.holding.institutionalAccess>=t.minInstitutionalAccess},
  {id:'reserve',actual:o.cashCents,target:t.minReserveCents,met:o.cashCents>=t.minReserveCents},
 ] as const;
 return {phase,terms:t,operational,checks,qualified:operational&&checks.every(c=>c.met)};
}
