import type {GameState,ValidationIssue} from '../domain/types';
import type {QuarterReport} from './quarterReport';
import {moneyFromCents} from '../domain/money';
import {hasVotingControl} from './corporateOwnership';
export const PRESS_START=16,AUDIT_COST=15_000_000,AUDITOR_ID='independent-assurance-office';
export type PressAction='disclose'|'audit'|'silence';
export type StoryKind='cyber-incident'|'service-leak'|'supplier-booking'|'grid-payment-delay'|'factory-expansion';
export interface PressStory {quarter:number;kind:StoryKind;subjectId:string;evidenceQuarter:number;reputationBefore?:number;reputationAfter?:number;response?:{quarter:number;action:PressAction;costCents:number;reputationBefore:number;reputationAfter:number;trustBefore:number;trustAfter:number}}
export interface PressReputation {activatedQuarter:number;stories:PressStory[]}
export type PressResult={ok:true;state:GameState}|{ok:false;issues:ValidationIssue[]};
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const customer=(s:GameState)=>s.actors.find(a=>a.organizationId==='asterion-ai');
const clamp=(n:number)=>Math.max(0,Math.min(100,n));
const eligible=(s:GameState)=>hasVotingControl(s)&&s.operatingCompanies.some(c=>c.organizationId==='nodeworks'&&(c.status??'operating')==='operating');
const fail=(code:string,message:string):PressResult=>({ok:false,issues:[{code,message}]});
export function pendingPress(s:GameState){return s.pressReputation?.stories.find(row=>(row.kind==='service-leak'||row.kind==='cyber-incident')&&!row.response);}
const effects:Record<PressAction,{reputation:number;trust:number;cost:number}>={disclose:{reputation:2,trust:2,cost:0},audit:{reputation:4,trust:4,cost:AUDIT_COST},silence:{reputation:-4,trust:-3,cost:0}};
function closeStory(s:GameState,action:PressAction){
 const row=pendingPress(s)!,company=org(s,'nodeworks')!,a=customer(s)!,e=effects[action],before=company.reputation,trust=a.hiddenMetrics.relationshipScore??65;
 if(e.cost){const auditor=org(s,AUDITOR_ID)!;company.cashCents=moneyFromCents(company.cashCents-e.cost);auditor.cashCents=moneyFromCents(auditor.cashCents+e.cost);}
 company.reputation=clamp(before+e.reputation);
 const score=clamp(trust+e.trust);a.hiddenMetrics.relationshipScore=score;a.hiddenMetrics.customerSatisfaction=score;
 // Reprice the customer's private willingness to pay, not existing contracts.
 const metrics=a.hiddenMetrics,factor=Math.max(.9,Math.min(1.06,1+(score-65)*.0015));
 for(const c of s.operatingCompanies.find(c=>c.organizationId==='nodeworks')?.contracts??[]){
  if(c.customerId!=='asterion-ai'||c.flexibility!=='contracted')continue;
  const max=metrics['baseRenewalMaxPrice:'+c.id]??metrics['renewalMaxPrice:'+c.id]??c.priceCentsPerMWQuarter;
  const min=metrics['baseRenewalMinVolume:'+c.id]??metrics['renewalMinVolume:'+c.id]??c.minimumWorkloadMW??c.workloadMW;
  metrics['baseRenewalMaxPrice:'+c.id]=max;metrics['baseRenewalMinVolume:'+c.id]=min;
  metrics['renewalMaxPrice:'+c.id]=Math.round(max*factor);
  metrics['renewalMinVolume:'+c.id]=Math.max(Math.max(0,min-.5),Math.min(c.workloadMW,min+(65-score)*.025));
 }
 const base=metrics.baseMaxFlexiblePriceCentsPerMWQuarter??metrics.maxFlexiblePriceCentsPerMWQuarter??44_000_000;
 metrics.baseMaxFlexiblePriceCentsPerMWQuarter=base;metrics.maxFlexiblePriceCentsPerMWQuarter=Math.round(base*factor);
 row.response={quarter:s.quarter,action,costCents:e.cost,reputationBefore:before,reputationAfter:company.reputation,trustBefore:trust,trustAfter:score};
}
export function executePress(s:GameState,quarter:number,action:PressAction):PressResult{
 const row=pendingPress(s),company=org(s,'nodeworks'),auditor=org(s,AUDITOR_ID);
 if(!row||quarter!==s.quarter||row.quarter!==quarter||!eligible(s)||!company||!customer(s)||!Object.prototype.hasOwnProperty.call(effects,action))return fail('press.unavailable','The press response is unavailable or stale.');
 const e=effects[action];
 if(e.cost&&(!auditor||company.cashCents<e.cost||!Number.isSafeInteger(auditor.cashCents+e.cost)))return fail('press.cash','NodeWorks cannot fund independent assurance.');
 const next=structuredClone(s);closeStory(next,action);return {ok:true,state:next};
}
/** Publish only evidenced prior-quarter service credits or settled boundary
 * events. No private rival balances, fabricated incidents or future outcomes. */
export function advancePress(s:GameState,report:QuarterReport):GameState{
 if(!s.pressReputation&&(!s.campaignIdentity||s.quarter<PRESS_START))return s;
 if(!org(s,'nodeworks')||!customer(s))return s;
 const next=structuredClone(s);
 if(!next.pressReputation){
  next.pressReputation={activatedQuarter:s.quarter,stories:[]};
  next.organizations.push({id:AUDITOR_ID,name:'Independent Assurance Office',kind:'supplier',cashCents:moneyFromCents(0),debtCents:moneyFromCents(0),reputation:75});
 }
 const t=next.pressReputation;
 const pending=pendingPress(next);
 if(pending&&pending.quarter<next.quarter)closeStory(next,'silence');
 if(t.stories.some(row=>row.quarter===next.quarter))return next;
 const lastLeak=t.stories.filter(row=>(row.kind==='service-leak'||row.kind==='cyber-incident')).at(-1);
 const breach=report.quarter===next.quarter-1&&report.companies.some(c=>c.companyId==='nodeworks'&&c.operations.fulfilledContracts.some(line=>line.serviceCreditCents>0));
 const cyber=report.quarter===next.quarter-1&&report.cyberDisruption?.incidentQuarter===report.quarter&&next.cyberResilience?.incident?.quarter===report.quarter;
 if(cyber&&eligible(next)||breach&&eligible(next)&&(!lastLeak||next.quarter-lastLeak.quarter>=4)){
  const company=org(next,'nodeworks')!,before=company.reputation;company.reputation=clamp(before-5);
  t.stories.push({quarter:next.quarter,kind:cyber?'cyber-incident':'service-leak',subjectId:'nodeworks',evidenceQuarter:report.quarter,reputationBefore:before,reputationAfter:company.reputation});
 }else if(report.factoryExpansion?.completedQuarter===next.quarter){
  t.stories.push({quarter:next.quarter,kind:'factory-expansion',subjectId:'silicon-vein',evidenceQuarter:next.quarter});
 }else{
  const latest=next.rivalEconomy?.history.at(-1);
  if(latest?.quarter===next.quarter){
   const kind=latest.energyDueCents+latest.openingEnergyArrearsCents>latest.energyPaidCents?'grid-payment-delay':latest.orderId?'supplier-booking':undefined;
   if(kind)t.stories.push({quarter:next.quarter,kind,subjectId:'kestrel-compute',evidenceQuarter:next.quarter});
  }
 }
 return next;
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const score=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100;
export function isPressReputation(v:unknown):v is PressReputation{
 return rec(v)&&Object.keys(v).length===2&&int(v.activatedQuarter)&&v.activatedQuarter>=PRESS_START&&Array.isArray(v.stories)&&v.stories.every(row=>rec(row)&&Object.keys(row).every(k=>['quarter','kind','subjectId','evidenceQuarter','reputationBefore','reputationAfter','response'].includes(k))&&int(row.quarter)&&int(row.evidenceQuarter)&&typeof row.subjectId==='string'&&['cyber-incident','service-leak','supplier-booking','grid-payment-delay','factory-expansion'].some(k=>k===row.kind)&&
 ((row.kind==='service-leak'||row.kind==='cyber-incident')?score(row.reputationBefore)&&score(row.reputationAfter)&&(row.response===undefined||rec(row.response)&&Object.keys(row.response).length===7&&int(row.response.quarter)&&['disclose','audit','silence'].includes(String(row.response.action))&&int(row.response.costCents)&&score(row.response.reputationBefore)&&score(row.response.reputationAfter)&&score(row.response.trustBefore)&&score(row.response.trustAfter)):row.reputationBefore===undefined&&row.reputationAfter===undefined&&row.response===undefined));
}
export function validatePress(s:GameState):ValidationIssue[]{
 const t=s.pressReputation,bad=():ValidationIssue[]=>[{code:'press.history_invalid',message:'Press history is invalid.'}];
 if(!t)return org(s,AUDITOR_ID)?bad():[];
 if(!isPressReputation(t)||!org(s,AUDITOR_ID)||t.activatedQuarter>s.quarter)return bad();
 let last=0,lastLeak=-100;
 for(const row of t.stories){
  if(row.quarter<=last||row.quarter<t.activatedQuarter||row.quarter>s.quarter||!org(s,row.subjectId))return bad();last=row.quarter;
  if((row.kind==='service-leak'||row.kind==='cyber-incident')){
   if(row.subjectId!=='nodeworks'||row.evidenceQuarter!==row.quarter-1||(row.kind==='service-leak'&&row.quarter-lastLeak<4)||(row.kind==='cyber-incident'&&s.cyberResilience?.incident?.quarter!==row.evidenceQuarter)||row.reputationAfter!==clamp(row.reputationBefore!-5))return bad();
   lastLeak=row.quarter;
   if(!row.response){if(row.quarter!==s.quarter)return bad();continue;}
   const a=row.response,e=effects[a.action];
   if(a.quarter<row.quarter||a.quarter>Math.min(s.quarter,row.quarter+1)||(a.quarter!==row.quarter&&a.action!=='silence')||a.costCents!==e.cost||a.reputationAfter!==clamp(a.reputationBefore+e.reputation)||a.trustAfter!==clamp(a.trustBefore+e.trust))return bad();
  }else if(row.evidenceQuarter!==row.quarter)return bad();
  else if(row.kind==='factory-expansion'){if(row.subjectId!=='silicon-vein'||s.resourceEconomy?.investment?.completedQuarter!==row.quarter)return bad();}
  else {
   const evidence=s.rivalEconomy?.history.find(e=>e.quarter===row.quarter);
   if(row.subjectId!=='kestrel-compute'||!evidence||(row.kind==='supplier-booking'?!evidence.orderId:evidence.energyDueCents+evidence.openingEnergyArrearsCents<=evidence.energyPaidCents))return bad();
  }
 }
 return [];
}
