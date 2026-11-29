import type {GameState,ValidationIssue,ServiceContract} from '../domain/types';
import {moneyFromCents} from '../domain/money';
import {hasVotingControl} from './corporateOwnership';
import {calculateEffectiveCapacityMW} from './economy';
import {regulatoryPowerRestricted} from './regulatoryInfluence';
import type {QuarterReport} from './quarterReport';

export const STATE_START=23,STATE_BUYER='regional-digital-services',STATE_CONTRACT='public-compute-service',STATE_MW=1,STATE_TERM=3,STATE_BUDGET=180_000_000;
export const STATE_PRICES={competitive:39_000_000,standard:46_000_000} as const;
export type StateBid='competitive'|'standard'|'pass';
export interface StateServiceObservation {quarter:number;deliveredMW:number;paidCents:number;serviceCreditCents:number;kept:boolean}
export interface StateProcurement {
 openedQuarter:number;appropriationCents:number;decision?:{quarter:number;bid:StateBid;outcome:'awarded'|'declined'|'passed';priceCents:number};
 observations:StateServiceObservation[];completedQuarter?:number;
}
export type StateResult={ok:true;state:GameState}|{ok:false;issues:ValidationIssue[]};
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks');
const fail=(code:string,message:string):StateResult=>({ok:false,issues:[{code,message}]});
const price=(bid:StateBid)=>bid==='pass'?0:STATE_PRICES[bid];
const clamp=(v:number)=>Math.max(0,Math.min(100,v));
function terms(q:number,p:number):ServiceContract{
 return {id:STATE_CONTRACT,customerId:STATE_BUYER,providerId:'nodeworks',workloadMW:STATE_MW,priceCentsPerMWQuarter:moneyFromCents(p),flexibility:'contracted',termEndQuarter:q+STATE_TERM-1,slaTargetReliability:.98,slaServiceCreditBps:2000};
}
export function stateBidEligible(s:GameState){
 const c=node(s),o=org(s,'nodeworks');
 return !!c&&!!o&&(c.status??'operating')==='operating'&&hasVotingControl(s)&&!regulatoryPowerRestricted(s)&&s.holding.institutionalAccess>=50&&o.reputation>=50&&c.capacity.reliability>=.98&&calculateEffectiveCapacityMW(c)-c.contracts.reduce((n,t)=>n+(t.flexibility==='contracted'?t.workloadMW:0),0)>=STATE_MW-1e-8;
}
/** Compare against a confidential competing benchmark only when Kestrel has
 * genuinely spare firm capacity. No simulated award to an untracked supplier. */
function wins(s:GameState,p:number){
 const c=node(s)!,r=s.actors.find(a=>a.organizationId==='kestrel-compute')?.hiddenMetrics;
 const merit=(c.capacity.reliability-.98)*100+org(s,'nodeworks')!.reputation/100+s.holding.institutionalAccess/100;
 const spare=r?(r.effectiveCapacityMW??0)-(r.currentWorkloadMW??0):0;
 const ceiling=spare>=STATE_MW&&r&&(r.reliability??0)>=.97?Math.min(50_000_000,Math.round((r.priceCentsPerMWQuarter??43_000_000)*(1+merit*.035))):50_000_000;
 return p<=ceiling;
}
export function executeStateBid(s:GameState,q:number,bid:StateBid):StateResult{
 const t=s.stateProcurement,c=node(s);
 if(!t||t.decision||t.openedQuarter!==q||s.quarter!==q||!['competitive','standard','pass'].includes(bid)||!c||!hasVotingControl(s))return fail('state.bid_unavailable','The public procurement response is unavailable or stale.');
 if(bid!=='pass'&&!stateBidEligible(s))return fail('state.bid_ineligible','NodeWorks does not meet the current public procurement requirements.');
 const next=structuredClone(s),n=node(next)!,p=price(bid);
 const outcome=bid==='pass'?'passed':wins(s,p)?'awarded':'declined';
 next.stateProcurement!.decision={quarter:q,bid,outcome,priceCents:p};
 if(outcome==='awarded'){
  n.contracts.push(terms(q,p));
  // Fixed public demand reserves real capacity ahead of flexible private demand.
  const room=Math.max(0,calculateEffectiveCapacityMW(n)-n.contracts.filter(t=>t.flexibility==='contracted').reduce((v,t)=>v+t.workloadMW,0));
  const flex=n.contracts.find(t=>t.id==='flexible-workload');
  if(flex){
   flex.workloadMW=Math.min(flex.workloadMW,room);
   const a=next.actors.find(a=>a.organizationId==='asterion-ai');if(a)a.hiddenMetrics.nodeworksFlexibleMW=flex.workloadMW;
  }
  n.deliveredWorkloadMW=Math.min(n.deliveredWorkloadMW,n.contracts.reduce((v,t)=>v+t.workloadMW,0));
 }
 return {ok:true,state:next};
}
/** Recognize exactly the net revenue already earned in the normal operations
 * report. Debit the appropriated public customer budget, never credit twice. */
export function debitStateCustomer(report:QuarterReport){
 const line=report.companies.find(c=>c.companyId==='nodeworks')?.operations.fulfilledContracts.find(c=>c.contractId===STATE_CONTRACT);
 if(!line)return;
 const bridge=report.entityCashBridges.find(b=>b.organizationId===STATE_BUYER);
 if(!bridge||bridge.closingCashCents<line.revenueCents)throw Error('Public procurement budget is insufficient.');
 bridge.operatingCashContributionCents=moneyFromCents(bridge.operatingCashContributionCents-line.revenueCents);
 bridge.netCashChangeCents=moneyFromCents(bridge.netCashChangeCents-line.revenueCents);
 bridge.closingCashCents=moneyFromCents(bridge.closingCashCents-line.revenueCents);
}
export function advanceStateProcurement(s:GameState,report:QuarterReport):GameState{
 const t=s.stateProcurement;
 if(!t){
  if(!s.campaignIdentity||!s.regulatoryInfluence||s.quarter<STATE_START)return s;
  const next=structuredClone(s);
  next.organizations.push({id:STATE_BUYER,name:'Regional Digital Services Agency',kind:'customer',cashCents:moneyFromCents(STATE_BUDGET),debtCents:moneyFromCents(0),reputation:85});
  next.stateProcurement={openedQuarter:s.quarter,appropriationCents:STATE_BUDGET,observations:[]};return next;
 }
 if(!t.decision&&s.quarter>t.openedQuarter){
  const next=structuredClone(s);next.stateProcurement!.decision={quarter:s.quarter,bid:'pass',outcome:'passed',priceCents:0};return next;
 }
 if(t.decision?.outcome!=='awarded'||t.completedQuarter!==undefined||report.quarter!==s.quarter-1||report.quarter!==t.decision.quarter+t.observations.length)return s;
 const line=report.companies.find(c=>c.companyId==='nodeworks')?.operations.fulfilledContracts.find(c=>c.contractId===STATE_CONTRACT);
 const deliveredMW=line?.deliveredMW??0,paidCents=line?.revenueCents??0,serviceCreditCents=line?.serviceCreditCents??0,kept=deliveredMW>=STATE_MW-1e-8&&serviceCreditCents===0;
 const next=structuredClone(s),n=next.stateProcurement!;
 n.observations.push({quarter:report.quarter,deliveredMW,paidCents,serviceCreditCents,kept});
 next.holding.institutionalAccess=clamp(next.holding.institutionalAccess+(kept?2:-5));
 if(n.observations.length===STATE_TERM)n.completedQuarter=s.quarter;
 return next;
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const mw=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=STATE_MW;
export function isStateProcurement(v:unknown):v is StateProcurement{
 return rec(v)&&Object.keys(v).every(k=>['openedQuarter','appropriationCents','decision','observations','completedQuarter'].includes(k))&&int(v.openedQuarter)&&v.openedQuarter>=STATE_START&&v.appropriationCents===STATE_BUDGET&&Array.isArray(v.observations)&&v.observations.length<=STATE_TERM&&v.observations.every(o=>rec(o)&&Object.keys(o).length===5&&int(o.quarter)&&mw(o.deliveredMW)&&int(o.paidCents)&&int(o.serviceCreditCents)&&typeof o.kept==='boolean')&&(v.completedQuarter===undefined||int(v.completedQuarter))&&
 (v.decision===undefined||rec(v.decision)&&Object.keys(v.decision).length===4&&int(v.decision.quarter)&&['competitive','standard','pass'].includes(String(v.decision.bid))&&['awarded','declined','passed'].includes(String(v.decision.outcome))&&int(v.decision.priceCents));
}
export function validateStateProcurement(s:GameState):ValidationIssue[]{
 const t=s.stateProcurement,buyer=org(s,STATE_BUYER),c=node(s),contract=c?.contracts.find(c=>c.id===STATE_CONTRACT),bad=():ValidationIssue[]=>[{code:'state.history_invalid',message:'Public procurement history is invalid.'}];
 if(!t)return buyer||contract?bad():[];
 if(!isStateProcurement(t)||!buyer||buyer.kind!=='customer'||buyer.debtCents!==0||t.openedQuarter>s.quarter||buyer.cashCents!==STATE_BUDGET-t.observations.reduce((v,o)=>v+o.paidCents,0))return bad();
 const d=t.decision;
 if(!d)return !contract&&t.openedQuarter===s.quarter&&!t.observations.length&&t.completedQuarter===undefined?[]:bad();
 if(d.priceCents!==price(d.bid)||d.quarter<t.openedQuarter||d.quarter>Math.min(s.quarter,t.openedQuarter+1)||(d.quarter!==t.openedQuarter&&d.bid!=='pass')||(d.bid==='pass')!==(d.outcome==='passed'))return bad();
 if(d.outcome!=='awarded')return !contract&&!t.observations.length&&t.completedQuarter===undefined?[]:bad();
 for(let i=0;i<t.observations.length;i++){
  const o=t.observations[i]!,gross=Math.round(o.deliveredMW*d.priceCents);
  if(o.quarter!==d.quarter+i||o.quarter>=s.quarter||o.paidCents+o.serviceCreditCents!==gross||![0,Math.round(gross*.2)].includes(o.serviceCreditCents)||o.kept!==(o.deliveredMW>=STATE_MW-1e-8&&o.serviceCreditCents===0))return bad();
 }
 if(t.observations.length!==Math.min(STATE_TERM,s.quarter-d.quarter))return bad();
 if(t.observations.length===STATE_TERM)return !contract&&t.completedQuarter===d.quarter+STATE_TERM?[]:bad();
 const expected=terms(d.quarter,d.priceCents);
 if(t.completedQuarter!==undefined||(!contract&&c?.status!=='liquidated'))return bad();
 if(contract&&(contract.renewalCounteroffer!==undefined||contract.renewalNoticeQuarters!==undefined||Object.entries(expected).some(([key,value])=>contract[key as keyof ServiceContract]!==value)))return bad();
 return [];
}
