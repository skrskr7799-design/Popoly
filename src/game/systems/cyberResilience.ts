import type {GameState,OperatingCompanyState,ValidationIssue} from '../domain/types';
import {moneyFromCents} from '../domain/money';
import {hasVotingControl} from './corporateOwnership';
export const CYBER_START=17,PROTECTION_COST=35_000_000,RECOVERY_COST=25_000_000,SECURITY_PROVIDER='independent-resilience-services';
export type CyberAction='prepare'|'isolate'|'recover';
export interface CyberIncident {quarter:number;protected:boolean;response?:'isolate'|'recover';responseQuarter?:number;costCents?:number}
export interface CyberResilience {activatedQuarter:number;protectedQuarter?:number;incident?:CyberIncident}
export type CyberResult={ok:true;state:GameState}|{ok:false;issues:ValidationIssue[]};
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const operating=(s:GameState)=>s.operatingCompanies.some(c=>c.organizationId==='nodeworks'&&(c.status??'operating')==='operating');
const eligible=(s:GameState)=>operating(s)&&hasVotingControl(s);
const fail=(code:string,message:string):CyberResult=>({ok:false,issues:[{code,message}]});
export function advanceCyber(s:GameState):GameState{
 if(!s.cyberResilience){
  if(!s.campaignIdentity||s.quarter<CYBER_START||!eligible(s))return s;
  const next=structuredClone(s);
  next.organizations.push({id:SECURITY_PROVIDER,name:'Independent Resilience Services',kind:'supplier',cashCents:moneyFromCents(0),debtCents:moneyFromCents(0),reputation:75});
  next.cyberResilience={activatedQuarter:s.quarter};return next;
 }
 if(s.cyberResilience.incident||s.quarter<=s.cyberResilience.activatedQuarter||!operating(s))return s;
 const next=structuredClone(s);next.cyberResilience!.incident={quarter:s.quarter,protected:s.cyberResilience.protectedQuarter!==undefined};return next;
}
export function cyberMultiplier(s:GameState){
 const i=s.cyberResilience?.incident;
 if(!i||s.quarter<i.quarter||s.quarter>i.quarter+1)return 1;
 if(s.quarter===i.quarter+1)return i.response?1:i.protected?.97:.85;
 if(i.response==='recover')return i.protected?.98:.92;
 if(i.response==='isolate')return i.protected?.85:.72;
 return i.protected?.94:.80;
}
export function applyCyberPressure(s:GameState,c:OperatingCompanyState):OperatingCompanyState{
 if(c.organizationId!=='nodeworks'||(c.status??'operating')!=='operating')return c;
 const multiplier=cyberMultiplier(s);if(multiplier===1)return c;
 return {...c,capacity:{...c.capacity,reliability:c.capacity.reliability*multiplier}};
}
export function executeCyber(s:GameState,quarter:number,action:CyberAction):CyberResult{
 const t=s.cyberResilience;
 if(!t||quarter!==s.quarter||!eligible(s)||!['prepare','isolate','recover'].includes(action))return fail('cyber.unavailable','The resilience decision is unavailable or stale.');
 if(action==='prepare'?(t.protectedQuarter!==undefined||!!t.incident):(!t.incident||t.incident.quarter!==quarter||t.incident.response!==undefined))return fail('cyber.unavailable','The resilience decision is unavailable or stale.');
 const cost=action==='prepare'?PROTECTION_COST:action==='recover'?RECOVERY_COST:0;
 const payer=org(s,'nodeworks'),supplier=org(s,SECURITY_PROVIDER);
 if(!payer||!supplier||payer.cashCents<cost||!Number.isSafeInteger(supplier.cashCents+cost))return fail('cyber.cash','NodeWorks cannot fund this resilience decision.');
 const next=structuredClone(s),state=next.cyberResilience!;
 org(next,'nodeworks')!.cashCents=moneyFromCents(payer.cashCents-cost);org(next,SECURITY_PROVIDER)!.cashCents=moneyFromCents(supplier.cashCents+cost);
 if(action==='prepare')state.protectedQuarter=quarter;
 else{state.incident!.response=action;state.incident!.responseQuarter=quarter;state.incident!.costCents=cost;}
 return {ok:true,state:next};
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function isCyberResilience(v:unknown):v is CyberResilience{
 return rec(v)&&Object.keys(v).every(k=>['activatedQuarter','protectedQuarter','incident'].includes(k))&&int(v.activatedQuarter)&&v.activatedQuarter>=CYBER_START&&(v.protectedQuarter===undefined||int(v.protectedQuarter))&&
 (v.incident===undefined||rec(v.incident)&&Object.keys(v.incident).every(k=>['quarter','protected','response','responseQuarter','costCents'].includes(k))&&int(v.incident.quarter)&&typeof v.incident.protected==='boolean'&&(v.incident.response===undefined||v.incident.response==='isolate'||v.incident.response==='recover')&&(v.incident.responseQuarter===undefined||int(v.incident.responseQuarter))&&(v.incident.costCents===undefined||int(v.incident.costCents)));
}
export function validateCyber(s:GameState):ValidationIssue[]{
 const t=s.cyberResilience,bad=():ValidationIssue[]=>[{code:'cyber.history_invalid',message:'Resilience history is invalid.'}];
 if(!t)return org(s,SECURITY_PROVIDER)?bad():[];
 if(!isCyberResilience(t)||!org(s,SECURITY_PROVIDER)||t.activatedQuarter>s.quarter)return bad();
 if(t.protectedQuarter!==undefined&&(t.protectedQuarter<t.activatedQuarter||t.protectedQuarter>s.quarter))return bad();
 const i=t.incident;if(!i)return [];
 if(i.quarter<=t.activatedQuarter||i.quarter>s.quarter||i.protected!==(t.protectedQuarter!==undefined)||(t.protectedQuarter!==undefined&&t.protectedQuarter>=i.quarter))return bad();
 if(i.response===undefined)return i.responseQuarter===undefined&&i.costCents===undefined?[]:bad();
 return i.responseQuarter===i.quarter&&i.costCents===(i.response==='recover'?RECOVERY_COST:0)?[]:bad();
}
