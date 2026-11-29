import type {GameState,ValidationIssue} from '../domain/types';
import {moneyFromCents} from '../domain/money';
import {hasVotingControl} from './corporateOwnership';

export const RESEARCH_COST=60_000_000, DEPLOYMENT_COST=25_000_000, EXTERNAL_LICENSE_COST=55_000_000, PATENT_LICENSE_COST=10_000_000;
export const RESEARCH_SUPPLIER='silicon-vein', RESEARCH_OWNER='nodeworks', LICENSEE='vela-edge';
export type ResearchAction='launch-research'|'deploy-patent'|'license-external'|'offer-license';
export interface ResearchProject {startQuarter:number;dueQuarter:number;completedQuarter?:number}
export interface TechnologyRecord {quarter:number;action:Exclude<ResearchAction,'offer-license'>|'license-patent';fromId:string;toId:string;costCents:number}
export interface TechnologyResearch {activatedQuarter:number;project?:ResearchProject;deployedQuarter?:number;externalQuarter?:number;offerQuarter?:number;licenseQuarter?:number;history:TechnologyRecord[]}
export type ResearchResult={ok:true;state:GameState}|{ok:false;issues:ValidationIssue[]};
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const company=(s:GameState,id:string)=>s.operatingCompanies.find(c=>c.organizationId===id);
const operating=(s:GameState,id:string)=>!!company(s,id)&&(company(s,id)!.status??'operating')==='operating';
const eligible=(s:GameState)=>operating(s,RESEARCH_OWNER)&&hasVotingControl(s);
const funding=(s:GameState,id:string,amount:number)=>!!org(s,id)&&(org(s,id)!.cashCents>=amount);
function pay(s:GameState,action:TechnologyRecord['action'],fromId:string,toId:string,costCents:number){
 const payer=org(s,fromId),recipient=org(s,toId);
 if(!payer||!recipient||payer.cashCents<costCents||!Number.isSafeInteger(recipient.cashCents+costCents))return false;
 payer.cashCents=moneyFromCents(payer.cashCents-costCents);
 recipient.cashCents=moneyFromCents(recipient.cashCents+costCents);
 s.technologyResearch!.history.push({quarter:s.quarter,action,fromId,toId,costCents});return true;
}
/** Seed-stable research delay, unknown until the expected milestone. */
function completion(seed:number,start:number){return start+2+((((Math.imul(seed,1664525)^Math.imul(start,1013904223))>>>0)%100)<25?1:0);}
export function energyEfficiency(s:GameState,id:string){
 const t=s.technologyResearch;if(!t)return 1;
 if(id===RESEARCH_OWNER){
  if(t.deployedQuarter!==undefined&&t.deployedQuarter<=s.quarter)return .88;
  if(t.externalQuarter!==undefined&&t.externalQuarter<=s.quarter)return .92;
 }
 if(id===LICENSEE&&t.licenseQuarter!==undefined&&t.licenseQuarter<=s.quarter)return .88;
 return 1;
}
const fail=(code:string,message:string):ResearchResult=>({ok:false,issues:[{code,message}]});
export function executeResearch(s:GameState,quarter:number,action:ResearchAction):ResearchResult{
 const t=s.technologyResearch;
 if(!t||quarter!==s.quarter||!eligible(s))return fail('research.authority','Technology decisions require current control of operating NodeWorks.');
 if(t.offerQuarter===quarter||t.history.some(r=>r.quarter===quarter&&r.action!=='license-patent'))return fail('research.limit','Only one technology decision may be made per quarter.');
 if(action==='launch-research'&&(t.project||t.externalQuarter!==undefined)||
 action==='deploy-patent'&&(t.project?.completedQuarter===undefined||t.deployedQuarter!==undefined||t.externalQuarter!==undefined)||
 action==='license-external'&&(t.project||t.externalQuarter!==undefined)||
 action==='offer-license'&&(t.project?.completedQuarter===undefined||t.offerQuarter!==undefined)||!['launch-research','deploy-patent','license-external','offer-license'].includes(action))return fail('research.unavailable','This technology decision is unavailable.');
 if(action==='offer-license'){const next=structuredClone(s);next.technologyResearch!.offerQuarter=quarter;return {ok:true,state:next};}
 const cost=action==='launch-research'?RESEARCH_COST:action==='deploy-patent'?DEPLOYMENT_COST:EXTERNAL_LICENSE_COST;
 const next=structuredClone(s),tech=next.technologyResearch!;
 if(!pay(next,action,RESEARCH_OWNER,RESEARCH_SUPPLIER,cost))return fail('research.cash','The operating company cannot fund this technology decision.');
 if(action==='launch-research')tech.project={startQuarter:quarter,dueQuarter:quarter+2};
 if(action==='deploy-patent')tech.deployedQuarter=quarter;
 if(action==='license-external')tech.externalQuarter=quarter;
 return {ok:true,state:next};
}
export function researchOptions(s:GameState){
 return (['launch-research','deploy-patent','license-external','offer-license'] as const).map(action=>{const r=executeResearch(s,s.quarter,action);return {action,available:r.ok,reason:r.ok?'':r.issues[0]?.message??'',costCents:action==='offer-license'?0:action==='launch-research'?RESEARCH_COST:action==='deploy-patent'?DEPLOYMENT_COST:EXTERNAL_LICENSE_COST};});
}
/** At a settled boundary a completed design becomes a patent. An independent
 * operator may buy a nonexclusive license if four quarters of indicative
 * power savings justify the price, while retaining a USD 600k cash reserve.
 * Both the license and the research payments are actual legal-entity transfers. */
export function advanceTechnologyResearch(s:GameState):GameState{
 if(!s.technologyResearch){
  if(!s.campaignIdentity||s.quarter<4||!eligible(s))return s;
  return {...s,technologyResearch:{activatedQuarter:s.quarter,history:[]}};
 }
 const next=structuredClone(s),t=next.technologyResearch!,p=t.project;
 if(p&&p.completedQuarter===undefined&&next.quarter>=completion(s.seed,p.startQuarter)&&operating(s,RESEARCH_OWNER))p.completedQuarter=next.quarter;
 if(p?.completedQuarter!==undefined&&t.offerQuarter!==undefined&&t.licenseQuarter===undefined&&next.quarter>t.offerQuarter&&operating(s,RESEARCH_OWNER)&&operating(s,LICENSEE)){
  const c=company(s,LICENSEE)!,market=s.regionalMarkets[0];
  if(market){
   const delivered=Math.min(c.deliveredWorkloadMW,Math.min(c.capacity.installedITMW,c.capacity.gridAllocationMW,c.capacity.commissionedEquipmentMW,c.capacity.operationalLimitMW)*c.capacity.reliability);
   const savings=Math.round(delivered*market.quarterHours*market.referenceEnergyPriceCentsPerMWh*.12*4);
   if(savings>=PATENT_LICENSE_COST&&!(s.operatingPayables??[]).some(p=>p.entityId===LICENSEE&&p.outstandingAmountCents>0)&&funding(s,LICENSEE,PATENT_LICENSE_COST+60_000_000)&&pay(next,'license-patent',LICENSEE,RESEARCH_OWNER,PATENT_LICENSE_COST))t.licenseQuarter=next.quarter;
  }
 }
 return next;
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function isTechnologyResearch(v:unknown):v is TechnologyResearch{
 return rec(v)&&Object.keys(v).every(k=>['activatedQuarter','project','deployedQuarter','externalQuarter','offerQuarter','licenseQuarter','history'].includes(k))&&int(v.activatedQuarter)&&v.activatedQuarter>=4&&
 (v.project===undefined||rec(v.project)&&Object.keys(v.project).every(k=>['startQuarter','dueQuarter','completedQuarter'].includes(k))&&int(v.project.startQuarter)&&v.project.dueQuarter===v.project.startQuarter+2&&(v.project.completedQuarter===undefined||int(v.project.completedQuarter)))&&
 (v.deployedQuarter===undefined||int(v.deployedQuarter))&&(v.externalQuarter===undefined||int(v.externalQuarter))&&(v.offerQuarter===undefined||int(v.offerQuarter))&&(v.licenseQuarter===undefined||int(v.licenseQuarter))&&Array.isArray(v.history)&&v.history.every(row=>rec(row)&&Object.keys(row).length===5&&int(row.quarter)&&['launch-research','deploy-patent','license-external','license-patent'].some(a=>a===row.action)&&typeof row.fromId==='string'&&typeof row.toId==='string'&&int(row.costCents));
}
export function validateTechnologyResearch(s:GameState):ValidationIssue[]{
 const t=s.technologyResearch,bad=():ValidationIssue[]=>[{code:'research.history_invalid',message:'Technology research history is invalid.'}];
 if(t===undefined)return [];
 if(!isTechnologyResearch(t)||t.activatedQuarter>s.quarter||!company(s,RESEARCH_OWNER))return bad();
 const seen=new Set<string>();let last=0;const quarters=new Set<number>();
 for(const row of t.history){
  if(row.quarter<last||row.quarter<t.activatedQuarter||row.quarter>s.quarter||seen.has(row.action)||!org(s,row.fromId)||!org(s,row.toId))return bad();
  const license=row.action==='license-patent';
  if(!license&&quarters.has(row.quarter))return bad();
  if(!license)quarters.add(row.quarter);
  const cost=row.action==='launch-research'?RESEARCH_COST:row.action==='deploy-patent'?DEPLOYMENT_COST:row.action==='license-external'?EXTERNAL_LICENSE_COST:PATENT_LICENSE_COST;
  if(row.costCents!==cost||row.fromId!==(license?LICENSEE:RESEARCH_OWNER)||row.toId!==(license?RESEARCH_OWNER:RESEARCH_SUPPLIER))return bad();
  seen.add(row.action);last=row.quarter;
 }
 const q=(action:TechnologyRecord['action'])=>t.history.find(r=>r.action===action)?.quarter;
 if(q('launch-research')!==t.project?.startQuarter||q('deploy-patent')!==t.deployedQuarter||q('license-external')!==t.externalQuarter||q('license-patent')!==t.licenseQuarter)return bad();
 const p=t.project;
 if(p&&(p.startQuarter<t.activatedQuarter||p.startQuarter>s.quarter||t.externalQuarter!==undefined))return bad();
 if(p?.completedQuarter!==undefined&&(p.completedQuarter<completion(s.seed,p.startQuarter)||p.completedQuarter>s.quarter))return bad();
 if(t.deployedQuarter!==undefined&&(p?.completedQuarter===undefined||t.deployedQuarter<p.completedQuarter))return bad();
 if(t.offerQuarter!==undefined&&(p?.completedQuarter===undefined||t.offerQuarter<p.completedQuarter||t.offerQuarter>s.quarter||quarters.has(t.offerQuarter)))return bad();
 if(t.licenseQuarter!==undefined&&(t.offerQuarter===undefined||t.licenseQuarter<=t.offerQuarter||!company(s,LICENSEE)))return bad();
 return [];
}
