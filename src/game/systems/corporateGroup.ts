import {assemblyRestricted,ASSEMBLY_MESSAGE} from './shareholderAssembly';
import type { GameState, ValidationIssue } from '../domain/types';
import type { QuarterReport } from './quarterReport';
import { moneyFromCents } from '../domain/money';
import { calculateEffectiveCapacityMW } from './economy';
import { acquisitionTransfers, VELA_ID, VELA_FOUNDER, VELA_INVESTOR, VELA_SHARES } from './acquisitions';

export const GROUP_ACTIONS=['capital-support','dividend','resilience-upgrade','conserve-workload','restore-workload'] as const;
export type GroupAction=typeof GROUP_ACTIONS[number];
export const SUPPORT_CENTS=50_000_000, DISTRIBUTION_CENTS=20_000_000, RESERVE_CENTS=60_000_000, UPGRADE_CENTS=15_000_000;
const SUPPLIER='silicon-vein';
export interface GroupTransfer {fromId:string;toId:string;cents:number}
export interface GroupRecord {quarter:number;companyId:string;action:GroupAction;transfers:GroupTransfer[];votingShares:number;completionQuarter?:number;completedQuarter?:number}
export type GroupResult={ok:true;state:GameState;record:GroupRecord}|{ok:false;issues:ValidationIssue[]};
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const own=(s:GameState,id:string)=>s.operatingCompanies.find(c=>c.organizationId===id);
const votes=(s:GameState,id:string)=>s.ownership.find(o=>o.companyId===id&&o.ownerId===s.holding.organizationId)?.votingShares??0;
export function controlsCompany(s:GameState,id:string){const c=own(s,id);return !!c&&votes(s,id)>c.issuedShares/2;}
export function canManageCompany(s:GameState,id:string){const c=own(s,id);return !!c&&(c.status??'operating')==='operating'&&controlsCompany(s,id);}
export function canContinueGroup(s:GameState){return s.groupManagementEnabled===true&&s.operatingCompanies.some(c=>c.organizationId!=='nodeworks'&&canManageCompany(s,c.organizationId));}
export function groupPortfolio(s:GameState,report:QuarterReport){
 const holding=s.holding.organizationId;
 const companies=s.operatingCompanies.filter(c=>c.status!=='liquidated').map(c=>{
   const controlled=controlsCompany(s,c.organizationId),entity=org(s,c.organizationId),operations=report.companies.find(x=>x.companyId===c.organizationId)?.operations;
   return {id:c.organizationId,name:entity?.name??c.organizationId,controlled,manageable:canManageCompany(s,c.organizationId),votingShare:votes(s,c.organizationId)/c.issuedShares,
    cashCents:entity?.cashCents??0,debtCents:s.debts.filter(d=>d.borrowerId===c.organizationId).reduce((n,d)=>n+d.principalCents,0),effectiveMW:calculateEffectiveCapacityMW(c),reliability:c.capacity.reliability,workloadMW:c.deliveredWorkloadMW,
    revenueCents:operations?.revenueCents??0,contributionCents:operations?.operatingCashContributionCents??0};
 });
 const controlled=companies.filter(c=>c.controlled);
 return {companies,controlledCount:controlled.length,holdingCashCents:org(s,holding)?.cashCents??0,
   consolidatedCashCents:(org(s,holding)?.cashCents??0)+controlled.reduce((n,c)=>n+c.cashCents,0),
   consolidatedDebtCents:s.debts.filter(d=>d.borrowerId===holding).reduce((n,d)=>n+d.principalCents,0)+controlled.reduce((n,c)=>n+c.debtCents,0),
   revenueCents:controlled.reduce((n,c)=>n+c.revenueCents,0),contributionCents:controlled.reduce((n,c)=>n+c.contributionCents,0),
   effectiveMW:controlled.reduce((n,c)=>n+c.effectiveMW,0)};
}
const fail=(code:string,message:string):GroupResult=>({ok:false,issues:[{code,message}]});
function clear(s:GameState,id:string){return !(s.operatingPayables??[]).some(p=>p.entityId===id&&p.outstandingAmountCents>0)&&!s.debts.some(d=>d.borrowerId===id&&((d.arrearsPrincipalCents??0)>0||(d.arrearsInterestCents??0)>0||d.paymentStatus==='defaulted'||d.covenantStatus==='breached'));}
function allocate(s:GameState,id:string,amount:number):GroupTransfer[]{
 const c=own(s,id)!;const owners=s.ownership.filter(o=>o.companyId===id&&o.shares>0).sort((a,b)=>a.ownerId.localeCompare(b.ownerId));
 let used=0;return owners.map((o,i)=>{const cents=i===owners.length-1?amount-used:Number(BigInt(amount)*BigInt(o.shares)/BigInt(c.issuedShares));used+=cents;return {fromId:id,toId:o.ownerId,cents};}).filter(t=>t.cents>0);
}
/** Existing shares are unchanged: support is an explicitly non-dilutive
 * capital contribution, including the economic benefit to minority holders. */
export function executeGroupAction(s:GameState,quarter:number,id:string,action:GroupAction):GroupResult{
 if(!s.groupManagementEnabled||quarter!==s.quarter||id!==VELA_ID||!GROUP_ACTIONS.includes(action)||!canManageCompany(s,id))return fail('group.authority','This subsidiary decision requires current voting control and an operating company.');
 if((s.groupHistory??[]).some(r=>r.quarter===quarter&&r.companyId===id))return fail('group.limit','A subsidiary decision has already been executed this quarter.');
 const holding=s.holding.organizationId,c=own(s,id)!,transfers:GroupTransfer[]=[];
 if(action==='capital-support')transfers.push({fromId:holding,toId:id,cents:SUPPORT_CENTS});
 if(action==='dividend'){
   if(assemblyRestricted(s))return fail('corporate.assembly',ASSEMBLY_MESSAGE);
   if(!clear(s,id)||(org(s,id)?.cashCents??0)-DISTRIBUTION_CENTS<RESERVE_CENTS)return fail('group.reserve','Dividend requires clear obligations and a subsidiary cash reserve of USD 600k.');
   transfers.push(...allocate(s,id,DISTRIBUTION_CENTS));
 }
 if(action==='resilience-upgrade'){
   if((s.groupHistory??[]).some(r=>r.companyId===id&&r.action===action)||c.capacity.reliability>=1)return fail('group.project','The subsidiary resilience upgrade is already funded or unnecessary.');
   if((org(s,id)?.cashCents??0)-UPGRADE_CENTS<RESERVE_CENTS||!clear(s,id))return fail('group.reserve','Investment requires clear obligations and a subsidiary cash reserve of USD 600k.');
   transfers.push({fromId:id,toId:SUPPLIER,cents:UPGRADE_CENTS});
 }
 const next=structuredClone(s);
 for(const t of transfers){const from=org(next,t.fromId),to=org(next,t.toId);if(!from||!to||from.cashCents<t.cents||!Number.isSafeInteger(to.cashCents+t.cents))return fail('group.cash','The legal entity cannot fund this transaction.');from.cashCents=moneyFromCents(from.cashCents-t.cents);to.cashCents=moneyFromCents(to.cashCents+t.cents);}
 if(action==='conserve-workload'||action==='restore-workload')own(next,id)!.deliveredWorkloadMW=Math.min(action==='conserve-workload'?1:1.5,c.contracts.reduce((n,t)=>n+t.workloadMW,0),calculateEffectiveCapacityMW(c));
 const record:GroupRecord={quarter,companyId:id,action,transfers,votingShares:votes(s,id),...(action==='resilience-upgrade'?{completionQuarter:quarter+2}:{})};
 next.groupHistory=[...(next.groupHistory??[]),record];return {ok:true,state:next,record};
}
export function groupOptions(s:GameState,id:string){return GROUP_ACTIONS.map(action=>{const r=executeGroupAction(s,s.quarter,id,action);return {action,available:r.ok,reason:r.ok?'':r.issues[0]?.message??'',record:r.ok?r.record:undefined};});}
export function advanceCorporateGroup(s:GameState):GameState{
 if(!s.acquisitionMarket)return s;
 const next=structuredClone(s);next.groupManagementEnabled=true;
 for(const row of next.groupHistory??[]){
   if(row.action!=='resilience-upgrade'||row.completedQuarter!==undefined||row.completionQuarter===undefined||row.completionQuarter>next.quarter)continue;
   const c=own(next,row.companyId);
   if(c&&(c.status??'operating')==='operating'){c.capacity.reliability=Math.min(1,c.capacity.reliability+.005);row.completedQuarter=next.quarter;}
 }
 return next;
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function isGroupRecord(v:unknown):v is GroupRecord{
 return rec(v)&&Object.keys(v).every(k=>['quarter','companyId','action','transfers','votingShares','completionQuarter','completedQuarter'].includes(k))&&int(v.quarter)&&v.quarter>0&&v.companyId===VELA_ID&&GROUP_ACTIONS.some(a=>a===v.action)&&int(v.votingShares)&&Array.isArray(v.transfers)&&v.transfers.every(t=>rec(t)&&Object.keys(t).length===3&&typeof t.fromId==='string'&&typeof t.toId==='string'&&int(t.cents)&&t.cents>0)&&(v.completionQuarter===undefined||int(v.completionQuarter))&&(v.completedQuarter===undefined||int(v.completedQuarter));
}
export function validateGroupHistory(s:GameState):ValidationIssue[]{
 const bad=():ValidationIssue[]=>[{code:'group.history_invalid',message:'Subsidiary capital history is invalid.'}];
 if(s.groupManagementEnabled!==undefined&&(s.groupManagementEnabled!==true||!s.acquisitionMarket))return bad();
 if(s.groupHistory===undefined)return [];
 if(!s.groupManagementEnabled||!Array.isArray(s.groupHistory)||!s.acquisitionMarket)return bad();
 let last=0,upgrades=0;
 const holding=s.holding.organizationId;
 for(const row of s.groupHistory){
  if(!isGroupRecord(row)||row.quarter<=last||row.quarter>s.quarter||row.quarter<s.acquisitionMarket.introducedQuarter||row.transfers.some(t=>!org(s,t.fromId)||!org(s,t.toId)||t.fromId===t.toId))return bad();
  // Same-quarter acquisition/disposal can precede or follow a group decision.
  // The recorded voting weight must be possible before or after that transaction.
  const prior=new Map([[VELA_FOUNDER,600_000],[VELA_INVESTOR,400_000],[holding,0]]);
  for(const a of acquisitionTransfers(s).filter(a=>a.quarter<row.quarter)){prior.set(a.fromId,(prior.get(a.fromId)??0)-a.shares);prior.set(a.toId,(prior.get(a.toId)??0)+a.shares);}
  const snapshots=[prior];
  for(const a of acquisitionTransfers(s).filter(a=>a.quarter===row.quarter)){
    const after=new Map(snapshots.at(-1)!);after.set(a.fromId,(after.get(a.fromId)??0)-a.shares);after.set(a.toId,(after.get(a.toId)??0)+a.shares);
    if('marketTrade' in a&&a.marketTrade==='fund')snapshots.length=0;
    snapshots.push(after);
  }
  const valid=snapshots.filter(b=>b.get(holding)===row.votingShares&&row.votingShares>VELA_SHARES/2);
  if(!valid.length)return bad();
  const single=(from:string,to:string,cents:number)=>row.transfers.length===1&&row.transfers[0]?.fromId===from&&row.transfers[0]?.toId===to&&row.transfers[0]?.cents===cents;
  if(row.action==='capital-support'&&!single(holding,VELA_ID,SUPPORT_CENTS))return bad();
  if(row.action==='resilience-upgrade'){if(++upgrades>1||!single(VELA_ID,SUPPLIER,UPGRADE_CENTS)||row.completionQuarter!==row.quarter+2||(row.completedQuarter!==undefined&&(row.completedQuarter<row.completionQuarter||row.completedQuarter>s.quarter)))return bad();}
  else if(row.completionQuarter!==undefined||row.completedQuarter!==undefined)return bad();
  if(row.action==='dividend'){
    if(assemblyRestricted(s,row.quarter))return bad();
    const matches=valid.some(b=>{
      const owners=[...b].filter(([,n])=>n>0).sort(([a],[b])=>a.localeCompare(b));let used=0;
      const expected=owners.map(([id,n],i)=>{const cents=i===owners.length-1?DISTRIBUTION_CENTS-used:Number(BigInt(DISTRIBUTION_CENTS)*BigInt(n)/BigInt(VELA_SHARES));used+=cents;return {fromId:VELA_ID,toId:id,cents};}).filter(t=>t.cents>0);
      return expected.length===row.transfers.length&&expected.every((t,i)=>t.fromId===row.transfers[i]?.fromId&&t.toId===row.transfers[i]?.toId&&t.cents===row.transfers[i]?.cents);
    });if(!matches)return bad();
  }
  if((row.action==='conserve-workload'||row.action==='restore-workload')&&row.transfers.length)return bad();
  last=row.quarter;
 }
 return [];
}
