import type {GameState,ValidationIssue} from '../domain/types';
import {moneyFromCents} from '../domain/money';
import type {QuarterReport} from './quarterReport';
import {OPTION_NET_SHARES} from './executiveManagement';

export const AURELIA_ID='aurelia-sovereign-fund',AURELIA_START=24,AURELIA_CAPITAL=800_000_000;
export const AURELIA_TERMS={minority:{shares:500_000,cents:150_000_000,term:2,reliability:.97},strategic:{shares:1_500_000,cents:450_000_000,term:4,reliability:.98}} as const;
export type SovereignAction=keyof typeof AURELIA_TERMS|'decline';
export interface SovereignObservation {quarter:number;reliability:number;operating:boolean;kept:boolean}
export interface SovereignCapital {
 openedQuarter:number;entryCapitalCents:number;
 decision?:{quarter:number;action:SovereignAction;shares:number;costCents:number;issuedBefore:number;holdingVotesBefore:number};
 observations:SovereignObservation[];completedQuarter?:number;
}
export type SovereignResult={ok:true;state:GameState}|{ok:false;issues:ValidationIssue[]};
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks');
const stake=(s:GameState,id:string)=>s.ownership.find(o=>o.ownerId===id&&o.companyId==='nodeworks');
const fail=(code:string,message:string):SovereignResult=>({ok:false,issues:[{code,message}]});
const clamp=(v:number)=>Math.max(0,Math.min(100,v));
export function sovereignDistributionRestricted(s:GameState){
 const d=s.sovereignCapital?.decision;
 return !!d&&d.action==='strategic'&&s.quarter>=d.quarter&&s.quarter<d.quarter+AURELIA_TERMS.strategic.term;
}
export function sovereignVote(s:GameState,ownerId:string,action:'subscribe-equity'|'distribute-dividend'):boolean|undefined{
 if(ownerId!==AURELIA_ID)return undefined;
 return action==='subscribe-equity'&&!sovereignDistributionRestricted(s);
}
export function executeSovereign(s:GameState,q:number,action:SovereignAction):SovereignResult{
 const t=s.sovereignCapital,c=node(s),fund=org(s,AURELIA_ID),target=org(s,'nodeworks'),votes=stake(s,s.holding.organizationId)?.votingShares??0;
 if(!t||t.decision||t.openedQuarter!==q||s.quarter!==q||!c||!fund||!target||!['minority','strategic','decline'].includes(action))return fail('sovereign.unavailable','The sovereign investment offer is unavailable or stale.');
 if(action!=='decline'){
  const terms=AURELIA_TERMS[action],reserved=s.executiveManagement?.optionVestQuarter!==undefined?OPTION_NET_SHARES:0;
  // The holding must itself have enough votes for a two-thirds directed issue.
  // Do not assume other shareholders support the strategic investor.
  if((c.status??'operating')!=='operating'||votes*3<c.issuedShares*2||votes-reserved<=(c.issuedShares+terms.shares)/2)return fail('sovereign.control','The equity issue requires sufficient shareholder authority and preserved voting control.');
  if(s.holding.institutionalAccess<45||target.reputation<45||c.capacity.reliability<terms.reliability)return fail('sovereign.eligibility','NodeWorks does not meet the sovereign investment requirements.');
  if(fund.cashCents<terms.cents||!Number.isSafeInteger(target.cashCents+terms.cents))return fail('sovereign.funding','The sovereign subscription cannot be funded.');
 }
 const next=structuredClone(s),n=node(next)!;
 const terms=action==='decline'?{shares:0,cents:0}:AURELIA_TERMS[action];
 next.sovereignCapital!.decision={quarter:q,action,shares:terms.shares,costCents:terms.cents,issuedBefore:c.issuedShares,holdingVotesBefore:votes};
 if(action!=='decline'){
  n.issuedShares+=terms.shares;
  next.ownership.push({ownerId:AURELIA_ID,companyId:'nodeworks',shares:terms.shares,votingShares:terms.shares});
  const buyer=org(next,AURELIA_ID)!,company=org(next,'nodeworks')!;
  buyer.cashCents=moneyFromCents(buyer.cashCents-terms.cents);company.cashCents=moneyFromCents(company.cashCents+terms.cents);
 }
 return {ok:true,state:next};
}
/** Boundary settlement uses actual service-period operating status and reliability,
 * not the opening projection. Shares remain after strategic conditions expire. */
export function advanceSovereign(s:GameState,opening:GameState,report:QuarterReport):GameState{
 const t=s.sovereignCapital;
 if(!t){
  if(!s.campaignIdentity||!s.stateProcurement||s.quarter<AURELIA_START)return s;
  const next=structuredClone(s);
  next.organizations.push({id:AURELIA_ID,name:'Aurelia Sovereign Investment Fund',kind:'holding',cashCents:moneyFromCents(AURELIA_CAPITAL),debtCents:moneyFromCents(0),reputation:82});
  next.sovereignCapital={openedQuarter:s.quarter,entryCapitalCents:AURELIA_CAPITAL,observations:[]};return next;
 }
 const d=t.decision;
 if(!d){
  if(s.quarter<=t.openedQuarter)return s;
  const next=structuredClone(s);next.sovereignCapital!.decision={quarter:s.quarter,action:'decline',shares:0,costCents:0,issuedBefore:node(s)?.issuedShares??0,holdingVotesBefore:stake(s,s.holding.organizationId)?.votingShares??0};return next;
 }
 if(d.action==='decline'||t.completedQuarter!==undefined||report.quarter!==s.quarter-1||report.quarter!==d.quarter+t.observations.length)return s;
 const terms=AURELIA_TERMS[d.action],c=node(opening);
 const operating=!!c&&(c.status??'operating')==='operating';
 // Actual effective service capacity reflects cyber and creditor pressure.
 const line=report.companies.find(row=>row.companyId==='nodeworks')?.operations;
 const physical=c?Math.min(c.capacity.installedITMW,c.capacity.gridAllocationMW,c.capacity.commissionedEquipmentMW,c.capacity.operationalLimitMW):0;
 // Use reported effective capacity relative to the opening physical limit,
 // capped by one; projects completing during settlement can improve it.
 const reliability=physical>0&&line?Math.max(0,Math.min(1,line.effectiveCapacityMW/physical)):0;
 const kept=operating&&reliability+1e-9>=terms.reliability;
 const next=structuredClone(s),n=next.sovereignCapital!;
 n.observations.push({quarter:report.quarter,reliability,operating,kept});
 next.holding.institutionalAccess=clamp(next.holding.institutionalAccess+(kept?1:-4));
 if(n.observations.length===terms.term)n.completedQuarter=s.quarter;
 return next;
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const ratio=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1;
export function isSovereignCapital(v:unknown):v is SovereignCapital{
 return rec(v)&&Object.keys(v).every(k=>['openedQuarter','entryCapitalCents','decision','observations','completedQuarter'].includes(k))&&int(v.openedQuarter)&&v.openedQuarter>=AURELIA_START&&v.entryCapitalCents===AURELIA_CAPITAL&&Array.isArray(v.observations)&&v.observations.length<=4&&v.observations.every(o=>rec(o)&&Object.keys(o).length===4&&int(o.quarter)&&ratio(o.reliability)&&typeof o.operating==='boolean'&&typeof o.kept==='boolean')&&(v.completedQuarter===undefined||int(v.completedQuarter))&&
 (v.decision===undefined||rec(v.decision)&&Object.keys(v.decision).length===6&&int(v.decision.quarter)&&['minority','strategic','decline'].includes(String(v.decision.action))&&int(v.decision.shares)&&int(v.decision.costCents)&&int(v.decision.issuedBefore)&&int(v.decision.holdingVotesBefore));
}
export function validateSovereign(s:GameState):ValidationIssue[]{
 const t=s.sovereignCapital,fund=org(s,AURELIA_ID),position=stake(s,AURELIA_ID),bad=():ValidationIssue[]=>[{code:'sovereign.history_invalid',message:'Sovereign investment history is invalid.'}];
 if(!t)return fund||position?bad():[];
 if(!isSovereignCapital(t)||!fund||fund.kind!=='holding'||fund.debtCents!==0||t.openedQuarter>s.quarter)return bad();
 const d=t.decision;
 if(!d)return !position&&fund.cashCents===AURELIA_CAPITAL&&t.openedQuarter===s.quarter&&!t.observations.length&&t.completedQuarter===undefined?[]:bad();
 if(d.quarter<t.openedQuarter||d.quarter>Math.min(s.quarter,t.openedQuarter+1)||d.holdingVotesBefore>d.issuedBefore)return bad();
 if(d.action==='decline')return d.shares===0&&d.costCents===0&&!position&&fund.cashCents===AURELIA_CAPITAL&&!t.observations.length&&t.completedQuarter===undefined?[]:bad();
 const terms=AURELIA_TERMS[d.action];
 if(d.quarter!==t.openedQuarter||d.shares!==terms.shares||d.costCents!==terms.cents||d.issuedBefore<=0||d.holdingVotesBefore*3<d.issuedBefore*2||d.holdingVotesBefore<=(d.issuedBefore+d.shares)/2||position?.shares!==d.shares||position.votingShares!==d.shares||fund.cashCents<AURELIA_CAPITAL-d.costCents)return bad();
 if(t.observations.length!==Math.min(terms.term,s.quarter-d.quarter))return bad();
 for(let i=0;i<t.observations.length;i++){const o=t.observations[i]!;if(o.quarter!==d.quarter+i||o.kept!==(o.operating&&o.reliability+1e-9>=terms.reliability))return bad();}
 return t.completedQuarter===(t.observations.length===terms.term?d.quarter+terms.term:undefined)?[]:bad();
}
