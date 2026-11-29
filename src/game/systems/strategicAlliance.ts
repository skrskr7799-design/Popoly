import type {GameState,ValidationIssue} from '../domain/types';
import type {QuarterReport} from './quarterReport';
import {moneyFromCents} from '../domain/money';
import {hasVotingControl} from './corporateOwnership';

export const ALLIANCE_START=19,ALLIANCE_TERM=3,ALLIANCE_DEPOSIT=30_000_000,ALLIANCE_TARGET_MW=1,ESCROW_ID='regional-commercial-escrow';
export type AllianceOutcome='fulfilled'|'breached'|'insolvency';
export interface AllianceObservation {quarter:number;deliveredMW:number;serviceCreditCents:number;kept:boolean}
export interface AllianceAgreement {signedQuarter:number;contractId:string;depositCents:number;observations:AllianceObservation[];outcome?:AllianceOutcome;closedQuarter?:number}
export interface StrategicAlliance {activatedQuarter:number;agreement?:AllianceAgreement}
export type AllianceResult={ok:true;state:GameState}|{ok:false;issues:ValidationIssue[]};
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const company=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks');
const customer=(s:GameState)=>s.actors.find(a=>a.organizationId==='asterion-ai');
const operating=(s:GameState)=>!!company(s)&&(company(s)!.status??'operating')==='operating';
const clamp=(n:number)=>Math.max(0,Math.min(100,n));
const fail=(code:string,message:string):AllianceResult=>({ok:false,issues:[{code,message}]});
/** Keep private commercial thresholds coherent with a relationship change;
 * existing contracts are not repriced. */
export function changeAllianceTrust(s:GameState,delta:number){
 const a=customer(s);if(!a)return;
 const m=a.hiddenMetrics,score=clamp((m.relationshipScore??65)+delta),factor=Math.max(.9,Math.min(1.06,1+(score-65)*.0015));
 m.relationshipScore=score;m.customerSatisfaction=score;
 for(const c of company(s)?.contracts??[]){
  if(c.customerId!=='asterion-ai'||c.flexibility!=='contracted')continue;
  const max=m['baseRenewalMaxPrice:'+c.id]??m['renewalMaxPrice:'+c.id]??c.priceCentsPerMWQuarter;
  const min=m['baseRenewalMinVolume:'+c.id]??m['renewalMinVolume:'+c.id]??c.minimumWorkloadMW??c.workloadMW;
  m['baseRenewalMaxPrice:'+c.id]=max;m['baseRenewalMinVolume:'+c.id]=min;
  m['renewalMaxPrice:'+c.id]=Math.round(max*factor);
  m['renewalMinVolume:'+c.id]=Math.max(Math.max(0,min-.5),Math.min(c.workloadMW,min+(65-score)*.025));
 }
 const base=m.baseMaxFlexiblePriceCentsPerMWQuarter??m.maxFlexiblePriceCentsPerMWQuarter??44_000_000;
 m.baseMaxFlexiblePriceCentsPerMWQuarter=base;m.maxFlexiblePriceCentsPerMWQuarter=Math.round(base*factor);
}
export function signAlliance(s:GameState,quarter:number):AllianceResult{
 const t=s.strategicAlliance,payer=org(s,'nodeworks'),escrow=org(s,ESCROW_ID),a=customer(s);
 if(!t||t.agreement||quarter!==s.quarter||!operating(s)||!hasVotingControl(s)||!payer||!escrow||!a)return fail('alliance.unavailable','The strategic agreement is unavailable or stale.');
 const contract=company(s)!.contracts.find(c=>c.customerId==='asterion-ai'&&c.flexibility==='flexible'&&c.workloadMW>=ALLIANCE_TARGET_MW);
 if(!contract||(a.hiddenMetrics.relationshipScore??65)<45)return fail('alliance.declined','Asterion is not willing to enter this service agreement under current conditions.');
 if(payer.cashCents<ALLIANCE_DEPOSIT||escrow.cashCents!==0)return fail('alliance.cash','NodeWorks cannot fund the performance deposit.');
 const next=structuredClone(s);
 org(next,'nodeworks')!.cashCents=moneyFromCents(payer.cashCents-ALLIANCE_DEPOSIT);
 org(next,ESCROW_ID)!.cashCents=moneyFromCents(ALLIANCE_DEPOSIT);
 next.strategicAlliance!.agreement={signedQuarter:quarter,contractId:contract.id,depositCents:ALLIANCE_DEPOSIT,observations:[]};
 return {ok:true,state:next};
}
function close(s:GameState,outcome:AllianceOutcome){
 const a=s.strategicAlliance!.agreement!,escrow=org(s,ESCROW_ID)!,recipient=org(s,outcome==='fulfilled'?'nodeworks':'asterion-ai')!;
 recipient.cashCents=moneyFromCents(recipient.cashCents+escrow.cashCents);escrow.cashCents=moneyFromCents(0);
 a.outcome=outcome;a.closedQuarter=s.quarter;
 changeAllianceTrust(s,outcome==='fulfilled'?5:-8);
}
/** Insolvency forfeits escrow before the company's estate is distributed.
 * The deposit is segregated from company cash throughout the agreement. */
export function terminateAllianceOnLiquidation(s:GameState,entityId:string):GameState{
 if(entityId!=='nodeworks'||!s.strategicAlliance?.agreement||s.strategicAlliance.agreement.outcome)return s;
 const next=structuredClone(s);close(next,'insolvency');return next;
}
/** Only the settled service report can satisfy a promise. Loss of shareholder
 * control does not cancel a legal entity's agreement. */
export function advanceAlliance(s:GameState,report:QuarterReport):GameState{
 if(!s.strategicAlliance){
  if(!s.campaignIdentity||s.quarter<ALLIANCE_START||!org(s,'nodeworks')||!org(s,'asterion-ai')||!customer(s))return s;
  const next=structuredClone(s);
  next.organizations.push({id:ESCROW_ID,name:'Regional Commercial Escrow',kind:'institution',cashCents:moneyFromCents(0),debtCents:moneyFromCents(0),reputation:80});
  next.strategicAlliance={activatedQuarter:s.quarter};return next;
 }
 const a=s.strategicAlliance.agreement;
 if(!a||a.outcome)return s;
 if(!operating(s))return terminateAllianceOnLiquidation(s,'nodeworks');
 if(report.quarter!==s.quarter-1||report.quarter<a.signedQuarter||a.observations.some(o=>o.quarter===report.quarter))return s;
 const line=report.companies.find(c=>c.companyId==='nodeworks')?.operations.fulfilledContracts.find(c=>c.contractId===a.contractId);
 const deliveredMW=line?.deliveredMW??0,serviceCreditCents=line?.serviceCreditCents??0,kept=deliveredMW+1e-9>=ALLIANCE_TARGET_MW&&serviceCreditCents===0;
 const next=structuredClone(s),agreement=next.strategicAlliance!.agreement!;
 agreement.observations.push({quarter:report.quarter,deliveredMW,serviceCreditCents,kept});
 if(!kept)close(next,'breached');
 else {changeAllianceTrust(next,3);if(agreement.observations.length===ALLIANCE_TERM)close(next,'fulfilled');}
 return next;
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function isStrategicAlliance(v:unknown):v is StrategicAlliance{
 return rec(v)&&Object.keys(v).every(k=>['activatedQuarter','agreement'].includes(k))&&int(v.activatedQuarter)&&v.activatedQuarter>=ALLIANCE_START&&
 (v.agreement===undefined||rec(v.agreement)&&Object.keys(v.agreement).every(k=>['signedQuarter','contractId','depositCents','observations','outcome','closedQuarter'].includes(k))&&int(v.agreement.signedQuarter)&&typeof v.agreement.contractId==='string'&&v.agreement.contractId.length>0&&v.agreement.depositCents===ALLIANCE_DEPOSIT&&Array.isArray(v.agreement.observations)&&v.agreement.observations.length<=ALLIANCE_TERM&&v.agreement.observations.every(o=>rec(o)&&Object.keys(o).length===4&&int(o.quarter)&&typeof o.deliveredMW==='number'&&Number.isFinite(o.deliveredMW)&&o.deliveredMW>=0&&int(o.serviceCreditCents)&&typeof o.kept==='boolean')&&(v.agreement.outcome===undefined||['fulfilled','breached','insolvency'].includes(String(v.agreement.outcome)))&&(v.agreement.closedQuarter===undefined||int(v.agreement.closedQuarter)));
}
export function validateAlliance(s:GameState):ValidationIssue[]{
 const t=s.strategicAlliance,escrow=org(s,ESCROW_ID),bad=():ValidationIssue[]=>[{code:'alliance.history_invalid',message:'Strategic alliance history is invalid.'}];
 if(!t)return escrow?bad():[];
 if(!isStrategicAlliance(t)||!escrow||escrow.kind!=='institution'||escrow.debtCents!==0||!org(s,'nodeworks')||!org(s,'asterion-ai')||!customer(s)||t.activatedQuarter>s.quarter)return bad();
 const a=t.agreement;if(!a)return escrow.cashCents===0?[]:bad();
 if(a.signedQuarter<t.activatedQuarter||a.signedQuarter>s.quarter)return bad();
 for(let i=0;i<a.observations.length;i++){
  const o=a.observations[i]!;
  if(o.quarter!==a.signedQuarter+i||o.quarter>=s.quarter||o.kept!==(o.deliveredMW+1e-9>=ALLIANCE_TARGET_MW&&o.serviceCreditCents===0)||(!o.kept&&i!==a.observations.length-1))return bad();
 }
 const last=a.observations.at(-1);
 if(!a.outcome)return a.closedQuarter===undefined&&escrow.cashCents===ALLIANCE_DEPOSIT&&a.observations.length<ALLIANCE_TERM&&a.observations.length===s.quarter-a.signedQuarter&&a.observations.every(o=>o.kept)&&company(s)?.status!=='liquidated'?[]:bad();
 if(a.closedQuarter===undefined||a.closedQuarter<a.signedQuarter||a.closedQuarter>s.quarter||escrow.cashCents!==0)return bad();
 if(a.outcome==='fulfilled')return a.observations.length===ALLIANCE_TERM&&a.observations.every(o=>o.kept)&&a.closedQuarter===last!.quarter+1?[]:bad();
 if(a.outcome==='breached')return last&&!last.kept&&a.closedQuarter===last.quarter+1?[]:bad();
 return a.observations.length<ALLIANCE_TERM&&a.observations.every(o=>o.kept)&&a.closedQuarter>=a.signedQuarter+a.observations.length&&a.closedQuarter<=a.signedQuarter+a.observations.length+1?[]:bad();
}
