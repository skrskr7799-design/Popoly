import type {GameState,ValidationIssue} from '../domain/types';
import {moneyFromCents} from '../domain/money';
import {hasVotingControl} from './corporateOwnership';
import {regulatoryPowerRestricted} from './regulatoryInfluence';

export const POLICY_START=25,POLICY_PROVIDER='regional-policy-analysis',POLICY_FEE=15_000_000,RESERVE_MW=1,RELEASE_LIMIT_MW=2;
export type PolicyAction='public-brief'|'independent-study'|'abstain';
export interface PolicySubmission {quarter:number;action:PolicyAction;costCents:number;access:number;reputation:number;publicServiceKept:number}
export interface PolicyEvidence {availableMW:number;committedMW:number;headroomMW:number;reliability:number;operating:boolean;restricted:boolean}
export interface PolicyResolution {quarter:number;evidence:PolicyEvidence;releasedMW:number;outcome:'open-access'|'reserve-retained'|'no-submission';accessBefore:number;accessAfter:number}
export interface PoliticalInfluence {openedQuarter:number;submission?:PolicySubmission;resolution?:PolicyResolution}
export type PolicyResult={ok:true;state:GameState}|{ok:false;issues:ValidationIssue[]};
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks');
const clamp=(v:number)=>Math.max(0,Math.min(100,v));
const fail=(code:string,message:string):PolicyResult=>({ok:false,issues:[{code,message}]});
function submission(s:GameState,action:PolicyAction):PolicySubmission{
 return {quarter:s.quarter,action,costCents:action==='independent-study'?POLICY_FEE:0,access:s.holding.institutionalAccess,reputation:org(s,'nodeworks')?.reputation??0,publicServiceKept:s.stateProcurement?.observations.filter(o=>o.kept).length??0};
}
function evidence(s:GameState):PolicyEvidence{
 const m=s.regionalMarkets[0],c=node(s);
 return {availableMW:m?.availablePowerMW??0,committedMW:m?.committedPowerMW??0,headroomMW:m?.immediateFirmPowerHeadroomMW??0,reliability:c?.capacity.reliability??0,operating:!!c&&(c.status??'operating')==='operating',restricted:regulatoryPowerRestricted(s)};
}
/** Solara's reserve position is a hard floor. The independent analysis can
 * establish a stronger case for access but cannot override physical limits,
 * regulatory restrictions or minimum service standards. */
function policyOutcome(p:PolicySubmission,e:PolicyEvidence){
 if(p.action==='abstain')return {outcome:'no-submission' as const,releasedMW:0};
 const merit=p.access+p.reputation+p.publicServiceKept*4+(p.action==='independent-study'?15:0);
 const available=Math.max(0,e.availableMW-e.committedMW-e.headroomMW-RESERVE_MW);
 const release=Math.min(RELEASE_LIMIT_MW,available);
 if(!e.operating||e.restricted||e.reliability<.97||p.access<40||p.reputation<45||merit<115||release<1)return {outcome:'reserve-retained' as const,releasedMW:0};
 return {outcome:'open-access' as const,releasedMW:release};
}
export function executePolicy(s:GameState,q:number,action:PolicyAction):PolicyResult{
 const t=s.politicalInfluence,payer=org(s,s.holding.organizationId),provider=org(s,POLICY_PROVIDER);
 if(!t||t.submission||t.resolution||q!==s.quarter||q!==t.openedQuarter||!payer||!provider||!['public-brief','independent-study','abstain'].includes(action))return fail('policy.unavailable','The policy consultation response is unavailable or stale.');
 if(action!=='abstain'&&(!hasVotingControl(s)||!node(s)||(node(s)?.status??'operating')!=='operating'))return fail('policy.authority','Policy representation requires a controlled operating subsidiary.');
 const p=submission(s,action);
 if(payer.cashCents<p.costCents||!Number.isSafeInteger(provider.cashCents+p.costCents))return fail('policy.cash','Meridian cannot fund the independent policy study.');
 const next=structuredClone(s);
 next.politicalInfluence!.submission=p;
 org(next,payer.id)!.cashCents=moneyFromCents(payer.cashCents-p.costCents);
 org(next,POLICY_PROVIDER)!.cashCents=moneyFromCents(provider.cashCents+p.costCents);
 return {ok:true,state:next};
}
/** One public consultation: submit during opening quarter, resolve after all
 * other quarter-boundary allocations. Released MW enter the common pool, never
 * any company's allocation; no new physical generation or free assets. */
export function advancePolicy(s:GameState):GameState{
 const t=s.politicalInfluence;
 if(!t){
  if(!s.campaignIdentity||!s.sovereignCapital||s.quarter<POLICY_START)return s;
  const next=structuredClone(s);
  next.organizations.push({id:POLICY_PROVIDER,name:'Regional Policy Analysis Institute',kind:'supplier',cashCents:moneyFromCents(0),debtCents:moneyFromCents(0),reputation:78});
  next.politicalInfluence={openedQuarter:s.quarter};return next;
 }
 if(t.resolution||s.quarter<=t.openedQuarter)return s;
 const next=structuredClone(s),n=next.politicalInfluence!;
 if(!n.submission)n.submission=submission(next,'abstain');
 const e=evidence(next),result=policyOutcome(n.submission,e),before=next.holding.institutionalAccess;
 if(result.releasedMW>0)next.regionalMarkets[0]!.immediateFirmPowerHeadroomMW+=result.releasedMW;
 next.holding.institutionalAccess=clamp(before+(result.outcome==='open-access'?2:0));
 n.resolution={quarter:next.quarter,evidence:e,...result,accessBefore:before,accessAfter:next.holding.institutionalAccess};
 return next;
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const score=(v:unknown):v is number=>finite(v)&&v<=100;
export function isPoliticalInfluence(v:unknown):v is PoliticalInfluence{
 return rec(v)&&Object.keys(v).every(k=>['openedQuarter','submission','resolution'].includes(k))&&int(v.openedQuarter)&&v.openedQuarter>=POLICY_START&&
 (v.submission===undefined||rec(v.submission)&&Object.keys(v.submission).length===6&&int(v.submission.quarter)&&['public-brief','independent-study','abstain'].includes(String(v.submission.action))&&int(v.submission.costCents)&&score(v.submission.access)&&score(v.submission.reputation)&&int(v.submission.publicServiceKept)&&v.submission.publicServiceKept<=3)&&
 (v.resolution===undefined||rec(v.resolution)&&Object.keys(v.resolution).length===6&&int(v.resolution.quarter)&&['open-access','reserve-retained','no-submission'].includes(String(v.resolution.outcome))&&finite(v.resolution.releasedMW)&&score(v.resolution.accessBefore)&&score(v.resolution.accessAfter)&&rec(v.resolution.evidence)&&Object.keys(v.resolution.evidence).length===6&&finite(v.resolution.evidence.availableMW)&&finite(v.resolution.evidence.committedMW)&&finite(v.resolution.evidence.headroomMW)&&finite(v.resolution.evidence.reliability)&&v.resolution.evidence.reliability<=1&&typeof v.resolution.evidence.operating==='boolean'&&typeof v.resolution.evidence.restricted==='boolean');
}
export function validatePolicy(s:GameState):ValidationIssue[]{
 const t=s.politicalInfluence,provider=org(s,POLICY_PROVIDER),bad=():ValidationIssue[]=>[{code:'policy.history_invalid',message:'Public policy consultation history is invalid.'}];
 if(!t)return provider?bad():[];
 if(!isPoliticalInfluence(t)||!provider||provider.kind!=='supplier'||provider.debtCents!==0||t.openedQuarter>s.quarter)return bad();
 const p=t.submission,r=t.resolution;
 if(!p)return !r&&s.quarter===t.openedQuarter&&provider.cashCents===0?[]:bad();
 if(p.quarter<t.openedQuarter||p.quarter>Math.min(s.quarter,t.openedQuarter+1)||(p.quarter!==t.openedQuarter&&p.action!=='abstain')||p.costCents!==(p.action==='independent-study'?POLICY_FEE:0)||provider.cashCents!==p.costCents)return bad();
 if(!r)return s.quarter===t.openedQuarter?[]:bad();
 const expected=policyOutcome(p,r.evidence);
 if(r.quarter!==t.openedQuarter+1||r.quarter>s.quarter||r.outcome!==expected.outcome||r.releasedMW!==expected.releasedMW||r.accessAfter!==clamp(r.accessBefore+(r.outcome==='open-access'?2:0)))return bad();
 return [];
}
