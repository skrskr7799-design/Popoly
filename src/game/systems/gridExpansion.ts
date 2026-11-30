import type {GameState,ValidationIssue} from '../domain/types';
import {moneyFromCents} from '../domain/money';
import {hasVotingControl} from './corporateOwnership';
import {regulatoryPowerRestricted} from './regulatoryInfluence';

export const GRID_EXPANSION_COST_CENTS=240_000_000;
export const GRID_EXPANSION_DURATION=4;
export const GRID_EXPANSION_START=9;
export const GRID_EXPANSION_LIMIT=3;
export const GRID_EXPANSION_COOLDOWN=2;
export const GRID_EXPANSION_MW=4;
export const GRID_SPONSOR_MW=2;
export const GRID_MARKET_MW=1;
export const GRID_EMERGENCY_MW=1;
export interface GridExpansionProject {
 startedQuarter:number; dueQuarter:number; costCents:number;
 status:'building'|'commissioned'|'cancelled';
 settledQuarter?:number;
}
const node=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks');
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const market=(s:GameState)=>s.regionalMarkets[0];
const projects=(s:GameState)=>s.gridExpansionProjects??[];
export type GridResult={ok:true;state:GameState}|{ok:false;issues:ValidationIssue[]};

export function gridExpansionReason(s:GameState):string|undefined{
 if(s.gridExpansionVersion!==1||s.quarter<GRID_EXPANSION_START||!s.energyMarket||!market(s))return 'Grid co-investment is not available yet.';
 if(!node(s)||(node(s)!.status??'operating')!=='operating'||!hasVotingControl(s))return 'Energy decisions require current control of an operating NodeWorks.';
 if(regulatoryPowerRestricted(s))return 'New firm-power initiatives are suspended during regulatory review or conditions.';
 const rows=projects(s),last=rows.at(-1);
 if(rows.length>=GRID_EXPANSION_LIMIT)return 'The regional expansion programme has reached its project limit.';
 if(last?.status==='building'||last?.settledQuarter!==undefined&&s.quarter<last.settledQuarter+GRID_EXPANSION_COOLDOWN)return 'The previous grid expansion is still in construction or its cooldown period.';
 if(market(s)!.committedPowerMW/market(s)!.availablePowerMW<.85)return 'Solara Grid requires at least 85% regional power utilization.';
 const payer=org(s,'nodeworks'),supplier=org(s,'solara-grid');
 if(!payer||!supplier||payer.cashCents<GRID_EXPANSION_COST_CENTS||!Number.isSafeInteger(supplier.cashCents+GRID_EXPANSION_COST_CENTS))return 'NodeWorks cannot fund the grid co-investment.';
 return undefined;
}
/** NodeWorks finances a defined share of Solara's construction programme.
 * Payment is a legal-entity transfer; no capacity or asset is granted at signing. */
export function startGridExpansion(s:GameState,quarter:number):GridResult{
 const reason=quarter!==s.quarter?'The grid co-investment offer is stale.':gridExpansionReason(s);
 if(reason)return {ok:false,issues:[{code:'grid.expansion_unavailable',message:reason}]};
 const next=structuredClone(s),payer=org(next,'nodeworks')!,supplier=org(next,'solara-grid')!;
 payer.cashCents=moneyFromCents(payer.cashCents-GRID_EXPANSION_COST_CENTS);
 supplier.cashCents=moneyFromCents(supplier.cashCents+GRID_EXPANSION_COST_CENTS);
 next.gridExpansionProjects=[...projects(next),{startedQuarter:quarter,dueQuarter:quarter+GRID_EXPANSION_DURATION,costCents:GRID_EXPANSION_COST_CENTS,status:'building'}];
 return {ok:true,state:next};
}
/** Commission exactly once. The public tranche goes into the shared headroom
 * that existing player and rival projects compete for; emergency capacity is
 * uncommitted and excluded from immediate firm headroom. */
export function advanceGridExpansion(s:GameState):GameState{
 if(s.gridExpansionVersion!==1)return s;
 const active=projects(s).find(p=>p.status==='building');
 if(!active)return s;
 const cancelled=node(s)?.status==='liquidated';
 if(!cancelled&&s.quarter<active.dueQuarter)return s;
 const next=structuredClone(s),p=projects(next).find(p=>p.status==='building')!;
 p.settledQuarter=next.quarter;
 p.status=cancelled?'cancelled':'commissioned';
 if(!cancelled){
  const m=market(next)!;
  m.availablePowerMW+=GRID_EXPANSION_MW;
  m.committedPowerMW+=GRID_SPONSOR_MW;
  m.immediateFirmPowerHeadroomMW+=GRID_MARKET_MW;
  node(next)!.capacity.gridAllocationMW+=GRID_SPONSOR_MW;
 }
 return next;
}
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n);
export function isGridExpansionProjects(v:unknown):v is GridExpansionProject[]{
 return Array.isArray(v)&&v.every(p=>p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).every(k=>['startedQuarter','dueQuarter','costCents','status','settledQuarter'].includes(k))&&int(p.startedQuarter)&&p.startedQuarter>=GRID_EXPANSION_START&&p.dueQuarter===p.startedQuarter+GRID_EXPANSION_DURATION&&p.costCents===GRID_EXPANSION_COST_CENTS&&['building','commissioned','cancelled'].includes(p.status)&&(p.settledQuarter===undefined||int(p.settledQuarter)));
}
export function validateGridExpansion(s:GameState):ValidationIssue[]{
 const bad=():ValidationIssue[]=>[{code:'grid.expansion_history_invalid',message:'Regional grid expansion history is invalid.'}];
 if(s.gridExpansionVersion===undefined)return s.gridExpansionProjects===undefined?[]:bad();
 if(s.gridExpansionVersion!==1||s.assetLedgerVersion!==1)return bad();
 const rows=projects(s);
 if(!isGridExpansionProjects(rows)||rows.length>GRID_EXPANSION_LIMIT)return bad();
 let nextStart=GRID_EXPANSION_START;
 for(const p of rows){
  if(p.startedQuarter<nextStart||p.startedQuarter>s.quarter)return bad();
  if(p.status==='building'){
   if(p.settledQuarter!==undefined||p.dueQuarter<=s.quarter||p!==rows.at(-1)||node(s)?.status==='liquidated')return bad();
  }else{
   if(p.settledQuarter===undefined||p.settledQuarter>s.quarter||p.settledQuarter<=p.startedQuarter||p.status==='commissioned'&&p.settledQuarter!==p.dueQuarter||p.status==='cancelled'&&(p.settledQuarter>p.dueQuarter||node(s)?.status!=='liquidated'))return bad();
   nextStart=p.settledQuarter+GRID_EXPANSION_COOLDOWN;
  }
 }
 // The authored scenario starts at 64 MW. Only this programme adds new supply.
 if(!market(s)||market(s)!.availablePowerMW!==64+rows.filter(p=>p.status==='commissioned').length*GRID_EXPANSION_MW)return bad();
 return [];
}
