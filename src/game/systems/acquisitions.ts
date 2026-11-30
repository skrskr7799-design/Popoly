import { ATLAS_ID, type EquityTrade } from './capitalMarket';
import { BIDDER_ID, type TenderSale } from './competitiveTender';
import type { GameState, ValidationIssue } from '../domain/types';
import { moneyFromCents } from '../domain/money';
export const VELA_ID='vela-edge', VELA_FOUNDER='vela-founder', VELA_INVESTOR='vela-investor', VELA_CUSTOMER='vela-customer';
export const VELA_SHARES=1_000_000;
export const VELA_ENTRY_CASH=80_000_000;
export type AcquisitionAction='friendly-control'|'minority-block'|'contested-tender'|'dispose-block';
export const ACQUISITION_ACTIONS:readonly AcquisitionAction[]=['friendly-control','minority-block','contested-tender','dispose-block'];
const TERMS={
  'friendly-control':{seller:VELA_FOUNDER,shares:600_000,price:300},
  'minority-block':{seller:VELA_INVESTOR,shares:400_000,price:250},
  'contested-tender':{seller:VELA_FOUNDER,shares:200_000,price:450},
  'dispose-block':{seller:VELA_FOUNDER,shares:200_000,price:225},
} as const;
export interface AcquisitionRecord{quarter:number;action:AcquisitionAction;fromId:string;toId:string;shares:number;costCents:number;controlAfter:boolean}
export interface AcquisitionMarket{introducedQuarter:number;entryCashCents:number;history:AcquisitionRecord[]}
export type AcquisitionResult={ok:true;state:GameState;record:AcquisitionRecord}|{ok:false;issues:ValidationIssue[]};
const company=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId===VELA_ID);
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id);
const stake=(s:GameState,id:string)=>s.ownership.find(o=>o.companyId===VELA_ID&&o.ownerId===id);
export const velaControl=(s:GameState)=>!!company(s)&&(stake(s,s.holding.organizationId)?.votingShares??0)>company(s)!.issuedShares/2;
/** Reveal a previously external operating business, with disclosed opening
 * balances and existing grid allocation drawn from the background market.
 * This does not grant Meridian assets, cash, or additional regional power. */
/** The Q5 entry is earned by Q1–Q3 settled evidence; Q6 remains the ordinary opening. */
export function acquisitionReadiness(s:GameState){
 const i=s.campaignIdentity,rows=i?.startedQuarter===1?i.quarters.filter(r=>r.quarter<=3):[];
 const growth=rows.some(r=>r.effectiveMW>=i!.baseline.effectiveMW+1);
 const healthy=rows.filter(r=>r.status==='operating'&&r.operatingContributionCents>0&&r.serviceCreditCents===0&&r.arrearsCents===0&&r.payablesCents===0&&r.covenantBreaches===0).length;
 return {settled:rows.length,growth,healthy};
}
export function acquisitionEntryQuarter(s:GameState){
 const {settled,growth,healthy}=acquisitionReadiness(s);
 return s.progressionVersion===1&&settled===3&&(growth||healthy===3)?5:6;
}
export function introduceAcquisitionMarket(s:GameState):GameState{
  if(s.acquisitionMarket||!s.campaignIdentity||s.quarter<acquisitionEntryQuarter(s))return s;
  const next=structuredClone(s);
  next.organizations.push(
    {id:VELA_ID,name:'Vela Edge Systems',kind:'operating_company',cashCents:moneyFromCents(VELA_ENTRY_CASH),debtCents:moneyFromCents(0),reputation:65},
    {id:VELA_FOUNDER,name:'Vela Founders',kind:'holding',cashCents:moneyFromCents(0),debtCents:moneyFromCents(0),reputation:60},
    {id:VELA_INVESTOR,name:'Vela Seed Partners',kind:'holding',cashCents:moneyFromCents(0),debtCents:moneyFromCents(0),reputation:58},
    {id:VELA_CUSTOMER,name:'Orion Analytics',kind:'customer',cashCents:moneyFromCents(0),debtCents:moneyFromCents(0),reputation:60});
  next.operatingCompanies.push({organizationId:VELA_ID,issuedShares:VELA_SHARES,capacity:{installedITMW:3,gridAllocationMW:2,commissionedEquipmentMW:3,operationalLimitMW:3,reliability:.98},
    deliveredWorkloadMW:1.5,cashCosts:{operationsAndStaffingCents:moneyFromCents(12_000_000),maintenanceCents:moneyFromCents(5_000_000),networkAndConnectivityCents:moneyFromCents(4_000_000),overheadComplianceInsuranceCents:moneyFromCents(4_000_000)},
    contracts:[{id:'vela-orion-service',customerId:VELA_CUSTOMER,providerId:VELA_ID,workloadMW:1.5,priceCentsPerMWQuarter:moneyFromCents(45_000_000),flexibility:'flexible'}]});
  next.ownership.push({ownerId:VELA_FOUNDER,companyId:VELA_ID,shares:600_000,votingShares:600_000},{ownerId:VELA_INVESTOR,companyId:VELA_ID,shares:400_000,votingShares:400_000});
  next.acquisitionMarket={introducedQuarter:s.quarter,entryCashCents:VELA_ENTRY_CASH,history:[]};
  return next;
}
const fail=(code:string,message:string):AcquisitionResult=>({ok:false,issues:[{code,message}]});
export function executeAcquisition(s:GameState,quarter:number,action:AcquisitionAction):AcquisitionResult{
  const m=s.acquisitionMarket,c=company(s),holding=s.holding.organizationId;
  if(!m||!c||quarter!==s.quarter||!ACQUISITION_ACTIONS.includes(action)||c.status==='liquidated'||c.status==='administration')return fail('acquisition.unavailable','Acquisition opportunity is unavailable or stale.');
  if(s.capitalMarket)return fail('acquisition.market','The secondary equity market supersedes fixed-price acquisition terms.');
  if(s.competitiveTender && (s.competitiveTender.closedQuarter===undefined || s.competitiveTender.closedQuarter===quarter || action!=='dispose-block'))return fail('acquisition.tender','The competitive tender supersedes these acquisition terms.');
  if(m.history.some(row=>row.quarter===quarter))return fail('acquisition.limit','Only one acquisition transaction may close per quarter.');
  const own=stake(s,holding)?.shares??0;
  // A friendly negotiated sale requires no pre-existing position; the
  // contested path needs the minority block first and a higher tender price.
  if(action==='friendly-control'&&own!==0||action==='minority-block'&&own!==0||action==='contested-tender'&&own!==400_000||action==='dispose-block'&&own<200_000)return fail('acquisition.terms','The current shareholding does not satisfy these transaction terms.');
  const terms=TERMS[action],selling=action==='dispose-block',from=selling?holding:terms.seller,to=selling?terms.seller:holding;
  const cost=terms.shares*terms.price;
  if((stake(s,from)?.shares??0)<terms.shares)return fail('acquisition.shares','The seller does not hold the offered block.');
  const buyer=org(s,to),seller=org(s,from);
  if(!buyer||!seller||buyer.cashCents<cost||!Number.isSafeInteger(seller.cashCents+cost))return fail('acquisition.cash','The buyer cannot fund the offered consideration.');
  const next=structuredClone(s),source=stake(next,from)!;
  source.shares-=terms.shares;source.votingShares-=terms.shares;
  const dest=stake(next,to);
  if(dest){dest.shares+=terms.shares;dest.votingShares+=terms.shares;}
  else next.ownership.push({ownerId:to,companyId:VELA_ID,shares:terms.shares,votingShares:terms.shares});
  org(next,to)!.cashCents=moneyFromCents(buyer.cashCents-cost);
  org(next,from)!.cashCents=moneyFromCents(seller.cashCents+cost);
  const record:AcquisitionRecord={quarter,action,fromId:from,toId:to,shares:terms.shares,costCents:cost,controlAfter:velaControl(next)};
  next.acquisitionMarket!.history.push(record);
  return {ok:true,state:next,record};
}
export function acquisitionOptions(s:GameState){
  return ACQUISITION_ACTIONS.map(action=>{const result=executeAcquisition(s,s.quarter,action);return {action,terms:TERMS[action],available:result.ok,reason:result.ok?'':result.issues[0]?.message??'',record:result.ok?result.record:undefined};});
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function isAcquisitionMarket(v:unknown):v is AcquisitionMarket{
 return rec(v)&&Object.keys(v).length===3&&int(v.introducedQuarter)&&v.introducedQuarter>=5&&v.entryCashCents===VELA_ENTRY_CASH&&Array.isArray(v.history)&&v.history.every(row=>rec(row)&&Object.keys(row).length===7&&int(row.quarter)&&ACQUISITION_ACTIONS.some(a=>a===row.action)&&typeof row.fromId==='string'&&typeof row.toId==='string'&&int(row.shares)&&int(row.costCents)&&typeof row.controlAfter==='boolean');
}
export function acquisitionTransfers(s:GameState): (AcquisitionRecord | TenderSale | EquityTrade)[]{
 const sale=s.competitiveTender?.sale;
 return [...(s.acquisitionMarket?.history??[]),...(sale?[sale]:[]),...(s.capitalMarket?.trades??[])].sort((a,b)=>a.quarter-b.quarter);
}
export function validateAcquisitionMarket(s:GameState):ValidationIssue[]{
 const m=s.acquisitionMarket,c=company(s),invalid=():ValidationIssue[]=>[{code:'acquisition.history_invalid',message:'Acquisition history or ownership is invalid.'}];
 if(!m)return c||[VELA_ID,VELA_FOUNDER,VELA_INVESTOR,VELA_CUSTOMER].some(id=>org(s,id))?invalid():[];
 if(!isAcquisitionMarket(m)||m.introducedQuarter<acquisitionEntryQuarter(s)||m.introducedQuarter>s.quarter||!c||c.issuedShares!==VELA_SHARES||![VELA_ID,VELA_FOUNDER,VELA_INVESTOR,VELA_CUSTOMER].every(id=>org(s,id)))return invalid();
 const holding=s.holding.organizationId, balances=new Map([[VELA_FOUNDER,600_000],[VELA_INVESTOR,400_000],[holding,0],[BIDDER_ID,0],[ATLAS_ID,0]]);
 let last=m.introducedQuarter-1;
 for(const row of acquisitionTransfers(s)){
   if('marketTrade' in row){
     if(!s.capitalMarket||row.quarter<s.capitalMarket.openedQuarter||row.quarter<last||row.quarter>s.quarter||!balances.has(row.fromId)||!balances.has(row.toId)||(balances.get(row.fromId)??0)<row.shares)return invalid();
     balances.set(row.fromId,balances.get(row.fromId)!-row.shares);balances.set(row.toId,balances.get(row.toId)!+row.shares);
     if(balances.get(ATLAS_ID)!>500_000)return invalid();
     last=row.quarter;continue;
   }
   if(s.capitalMarket&&row.quarter>=s.capitalMarket.openedQuarter)return invalid();
   if(!('action' in row)){
     if(row.quarter<=last||row.quarter>s.quarter||row.fromId!==VELA_FOUNDER||![holding,BIDDER_ID].includes(row.toId)||row.shares!==600_000||(balances.get(row.fromId)??0)<row.shares)return invalid();
     balances.set(row.fromId,balances.get(row.fromId)!-row.shares);balances.set(row.toId,(balances.get(row.toId)??0)+row.shares);last=row.quarter;continue;
   }
   if(s.competitiveTender&&row.quarter>=s.competitiveTender.openedQuarter&&(s.competitiveTender.closedQuarter===undefined||row.quarter<=s.competitiveTender.closedQuarter||row.action!=='dispose-block'))return invalid();
   const terms=TERMS[row.action],sell=row.action==='dispose-block',from=sell?holding:terms.seller,to=sell?terms.seller:holding,own=balances.get(holding)!;
   if(row.quarter<=last||row.quarter>s.quarter||row.fromId!==from||row.toId!==to||row.shares!==terms.shares||row.costCents!==terms.shares*terms.price||(balances.get(from)??0)<row.shares||
      ((row.action==='friendly-control'||row.action==='minority-block')&&own!==0)||(row.action==='contested-tender'&&own!==400_000)||(sell&&own<200_000))return invalid();
   balances.set(from,balances.get(from)!-row.shares);balances.set(to,balances.get(to)!+row.shares);
   if(row.controlAfter!==(balances.get(holding)!>VELA_SHARES/2))return invalid();
   last=row.quarter;
 }
 if([...balances].some(([id,n])=>(stake(s,id)?.shares??0)!==n||(stake(s,id)?.votingShares??0)!==n)||s.ownership.some(o=>o.companyId===VELA_ID&&!balances.has(o.ownerId)))return invalid();
 return [];
}
