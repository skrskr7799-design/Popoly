import type {GameState,ValidationIssue} from '../domain/types';
import {moneyFromCents} from '../domain/money';
import {hasVotingControl} from './corporateOwnership';

export const REGULATORY_START=22,COUNSEL_FEE=12_000_000,COUNSEL_ID='regional-compliance-counsel';
export type RegulatoryAction='transparency'|'counsel'|'defer';
export interface RegulatoryReview {
 openedQuarter:number;gridUtilization:number;companyShare:number;reliability:number;
 decision?:{quarter:number;action:RegulatoryAction;costCents:number;outcome:'cleared'|'conditions';accessBefore:number;accessAfter:number;restrictedThroughQuarter?:number};
}
export interface RegulatoryInfluence {activatedQuarter:number;review?:RegulatoryReview}
export type RegulatoryResult={ok:true;state:GameState}|{ok:false;issues:ValidationIssue[]};
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks');
const operating=(s:GameState)=>!!node(s)&&(node(s)!.status??'operating')==='operating';
const clamp=(n:number)=>Math.max(0,Math.min(100,n));
const fail=(code:string,message:string):RegulatoryResult=>({ok:false,issues:[{code,message}]});
function ruling(r:RegulatoryReview,action:RegulatoryAction){
 // Counsel addresses procedural complexity, not poor reliability or concentration.
 const cleared=action!=='defer'&&r.reliability>=.97&&r.companyShare<=(action==='counsel'?.45:.35);
 return {outcome:cleared?'cleared' as const:'conditions' as const,delta:cleared?4:action==='defer'?-8:-3};
}
function settle(s:GameState,action:RegulatoryAction){
 const next=structuredClone(s),r=next.regulatoryInfluence!.review!,before=next.holding.institutionalAccess;
 const cost=action==='counsel'?COUNSEL_FEE:0;
 if(cost){const payer=org(next,'nodeworks')!,counsel=org(next,COUNSEL_ID)!;
  payer.cashCents=moneyFromCents(payer.cashCents-cost);counsel.cashCents=moneyFromCents(counsel.cashCents+cost);}
 const result=ruling(r,action);
 next.holding.institutionalAccess=clamp(before+result.delta);
 r.decision={quarter:next.quarter,action,costCents:cost,outcome:result.outcome,accessBefore:before,accessAfter:next.holding.institutionalAccess,
  ...(result.outcome==='conditions'?{restrictedThroughQuarter:next.quarter+1}:{})};
 return next;
}
/** Open only on an observed congested grid; no new review during an existing case.
 * First pass supports one review; existing allocations are never confiscated. */
export function advanceRegulatory(s:GameState):GameState{
 if(!s.regulatoryInfluence&&(!s.campaignIdentity||!s.marketIntelligence||s.quarter<REGULATORY_START||!org(s,'regional-infrastructure-authority')))return s;
 let next=s;
 if(!next.regulatoryInfluence){
  next=structuredClone(s);
  next.regulatoryInfluence={activatedQuarter:s.quarter};
  next.organizations.push({id:COUNSEL_ID,name:'Regional Compliance Counsel',kind:'supplier',cashCents:moneyFromCents(0),debtCents:moneyFromCents(0),reputation:76});
 }
 const existing=next.regulatoryInfluence!.review;
 if(existing)return !existing.decision&&next.quarter>existing.openedQuarter?settle(next,'defer'):next;
 const m=next.regionalMarkets[0],c=node(next);
 if(!m||!c||!operating(next)||m.availablePowerMW<=0||m.committedPowerMW<=0)return next;
 const gridUtilization=m.committedPowerMW/m.availablePowerMW,companyShare=c.capacity.gridAllocationMW/m.committedPowerMW;
 if(gridUtilization<.9||companyShare<.2)return next;
 const opened=structuredClone(next);
 opened.regulatoryInfluence!.review={openedQuarter:next.quarter,gridUtilization,companyShare,reliability:c.capacity.reliability};
 return opened;
}
export function executeRegulatory(s:GameState,quarter:number,action:RegulatoryAction):RegulatoryResult{
 const r=s.regulatoryInfluence?.review,payer=org(s,'nodeworks'),counsel=org(s,COUNSEL_ID);
 if(!r||r.decision||r.openedQuarter!==quarter||s.quarter!==quarter||!operating(s)||!hasVotingControl(s)||!payer||!counsel||!['transparency','counsel','defer'].includes(action))return fail('regulatory.unavailable','The regulatory response is unavailable or stale.');
 if(action==='counsel'&&(payer.cashCents<COUNSEL_FEE||!Number.isSafeInteger(counsel.cashCents+COUNSEL_FEE)))return fail('regulatory.cash','NodeWorks cannot fund independent regulatory counsel.');
 return {ok:true,state:settle(s,action)};
}
export function regulatoryPowerRestricted(s:GameState){
 const r=s.regulatoryInfluence?.review;
 return !!r&&(!r.decision||(r.decision.restrictedThroughQuarter??0)>=s.quarter);
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const score=(v:unknown):v is number=>finite(v)&&v<=100;
export function isRegulatoryInfluence(v:unknown):v is RegulatoryInfluence{
 return rec(v)&&Object.keys(v).every(k=>['activatedQuarter','review'].includes(k))&&int(v.activatedQuarter)&&v.activatedQuarter>=REGULATORY_START&&
 (v.review===undefined||rec(v.review)&&Object.keys(v.review).every(k=>['openedQuarter','gridUtilization','companyShare','reliability','decision'].includes(k))&&int(v.review.openedQuarter)&&finite(v.review.gridUtilization)&&v.review.gridUtilization>=.9&&finite(v.review.companyShare)&&v.review.companyShare>=.2&&finite(v.review.reliability)&&v.review.reliability<=1&&
 (v.review.decision===undefined||rec(v.review.decision)&&Object.keys(v.review.decision).every(k=>['quarter','action','costCents','outcome','accessBefore','accessAfter','restrictedThroughQuarter'].includes(k))&&int(v.review.decision.quarter)&&['transparency','counsel','defer'].includes(String(v.review.decision.action))&&int(v.review.decision.costCents)&&['cleared','conditions'].includes(String(v.review.decision.outcome))&&score(v.review.decision.accessBefore)&&score(v.review.decision.accessAfter)&&(v.review.decision.restrictedThroughQuarter===undefined||int(v.review.decision.restrictedThroughQuarter))));
}
export function validateRegulatory(s:GameState):ValidationIssue[]{
 const t=s.regulatoryInfluence,counsel=org(s,COUNSEL_ID),bad=():ValidationIssue[]=>[{code:'regulatory.history_invalid',message:'Regulatory history is invalid.'}];
 if(!t)return counsel?bad():[];
 if(!isRegulatoryInfluence(t)||!counsel||counsel.kind!=='supplier'||!org(s,'regional-infrastructure-authority')||t.activatedQuarter>s.quarter)return bad();
 const r=t.review;
 if(!r)return counsel.cashCents===0?[]:bad();
 if(r.openedQuarter<t.activatedQuarter||r.openedQuarter>s.quarter)return bad();
 const d=r.decision;
 if(!d)return r.openedQuarter===s.quarter&&counsel.cashCents===0?[]:bad();
 const expected=ruling(r,d.action),cost=d.action==='counsel'?COUNSEL_FEE:0;
 if(d.quarter<r.openedQuarter||d.quarter>Math.min(s.quarter,r.openedQuarter+1)||(d.quarter!==r.openedQuarter&&d.action!=='defer')||d.costCents!==cost||counsel.cashCents!==cost||d.outcome!==expected.outcome||d.accessAfter!==clamp(d.accessBefore+expected.delta)||d.restrictedThroughQuarter!==(d.outcome==='conditions'?d.quarter+1:undefined))return bad();
 return [];
}
