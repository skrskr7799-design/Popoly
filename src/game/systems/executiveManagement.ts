import {mandatePressure} from './corporateMandates';
import { AURELIA_ID } from './sovereignCapital';
import { canManageCompany } from './corporateGroup';
import type { GameState, ValidationIssue } from '../domain/types';
import { moneyFromCents } from '../domain/money';
import { recentDistribution, HALDEN_ID } from './activistInvestors';

const TARGET='nodeworks', LENA='lena-orlova', REPLACEMENT='cto-successor';
export const BOARD_SEATS=5;
export const RETENTION_CENTS=25_000_000;
export const REPLACEMENT_CENTS=20_000_000;
export const OPTION_UNITS=100_000;
export const OPTION_STRIKE_CENTS=100;
export const OPTION_REFERENCE_CENTS=200;
export const OPTION_NET_SHARES=OPTION_UNITS*(OPTION_REFERENCE_CENTS-OPTION_STRIKE_CENTS)/OPTION_REFERENCE_CENTS;
export type ExecutiveAction='retain-cash'|'retain-options'|'release-cto'|'hire-successor';
export interface BoardVote { ownerId:string; seats:number; support:boolean }
export interface ExecutiveRecord { quarter:number; action:ExecutiveAction|'option-vested'|'offer-expired'; costCents:number; shares:number; reliabilityDelta:number; votes:BoardVote[] }
export interface ExecutiveState { activatedQuarter:number; cto:'lena'|'vacant'|'successor'; offerQuarter:number; optionVestQuarter?:number; lostReliability:number; history:ExecutiveRecord[] }
export type ExecutiveResult={ok:true;state:GameState;record:ExecutiveRecord}|{ok:false;issues:ValidationIssue[]};
const company=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId===TARGET);
const holdingStake=(s:GameState)=>s.ownership.find(o=>o.ownerId===s.holding.organizationId&&o.companyId===TARGET);
const live=(s:GameState)=>!!company(s)&&!['administration','liquidated'].includes(company(s)!.status??'operating');
export function boardSeats(state:GameState) {
  const own=company(state);
  if(!own)return [];
  const entries=state.ownership.filter(o=>o.companyId===TARGET&&o.votingShares>0).map(o=>{
    const exact=o.votingShares/own.issuedShares*BOARD_SEATS;
    return {ownerId:o.ownerId,seats:Math.floor(exact),remainder:exact-Math.floor(exact)};
  }).sort((a,b)=>b.remainder-a.remainder||a.ownerId.localeCompare(b.ownerId));
  const left=BOARD_SEATS-entries.reduce((n,o)=>n+o.seats,0);
  for(let i=0;i<left&&i<entries.length;i++)entries[i]!.seats++;
  return entries.filter(o=>o.seats>0).map(({ownerId,seats})=>({ownerId,seats}));
}
export function boardBallot(state:GameState, proposal:'growth'|'technical'|'retention'):BoardVote[] {
  const strained=new Set(proposal==='growth'?mandatePressure(state).map(p=>p.ownerId):[]);
  return boardSeats(state).map(o=>({...o,support:o.ownerId===state.holding.organizationId||(!strained.has(o.ownerId)&&(o.ownerId==='founders-employees'||
    (proposal==='technical'&&(o.ownerId==='regional-infrastructure-fund'||o.ownerId===AURELIA_ID))||
    (proposal==='growth'&&recentDistribution(state)&&(o.ownerId===HALDEN_ID||o.ownerId==='regional-infrastructure-fund'))))}));
}
export const boardApproved=(votes:BoardVote[])=>votes.reduce((n,v)=>n+(v.support?v.seats:0),0)>BOARD_SEATS/2;
export function validateBoardPlan(state:GameState,initiatives:readonly string[]):ValidationIssue[]{
  if(!state.executiveManagement||!initiatives.length)return [];
  const growth=initiatives.some(id=>['capacity-expansion-phase-i','secure-equipment-allocation','negotiate-firm-power'].includes(id));
  if(boardApproved(boardBallot(state,growth?'growth':'technical')))return [];
  return [{code:'board.plan_rejected',message:'The board did not approve the proposed investment plan.'}];
}
const fail=(code:string,message:string):ExecutiveResult=>({ok:false,issues:[{code,message}]});
function ensurePerson(s:GameState,id:string){
  if(!s.organizations.some(o=>o.id===id))s.organizations.push({id,name:id===LENA?'Lena Orlova':'Technical successor',kind:'institution',cashCents:moneyFromCents(0),debtCents:moneyFromCents(0),reputation:65});
  return s.organizations.find(o=>o.id===id)!;
}
function departure(next:GameState, action:'release-cto'|'offer-expired', votes:BoardVote[]):ExecutiveRecord {
  const m=next.executiveManagement!, c=company(next)!;
  const loss=Math.min(.01,c.capacity.reliability);
  c.capacity.reliability-=loss;
  m.cto='vacant';m.lostReliability=loss;
  const row:ExecutiveRecord={quarter:next.quarter,action,costCents:0,shares:0,reliabilityDelta:-loss,votes};
  m.history.push(row);return row;
}
/** Immediate, explicit compensation decision at a stable planning boundary.
 * Option exercise is cashless: net existing holding shares, no issuance or
 * external cash. One decision per quarter, excluding automatic vesting. */
export function executeExecutiveAction(state:GameState,quarter:number,action:ExecutiveAction):ExecutiveResult{
  const m=state.executiveManagement;
  if(!m||quarter!==state.quarter||!live(state)||(state.groupManagementEnabled&&!canManageCompany(state,'nodeworks')))return fail('executive.unavailable','Executive decision is unavailable or stale.');
  if(m.history.some(r=>r.quarter===quarter&&r.action!=='option-vested'))return fail('executive.limit','An executive decision has already been settled this quarter.');
  const isOffer=m.cto==='lena'&&quarter===m.offerQuarter&&!m.history.some(r=>['retain-cash','retain-options','release-cto','offer-expired'].includes(r.action));
  if(action==='hire-successor'?m.cto!=='vacant':!isOffer||!['retain-cash','retain-options','release-cto'].includes(action))return fail('executive.unavailable','Executive decision is unavailable or stale.');
  const votes=boardBallot(state,'retention');
  if(action!=='release-cto'&&!boardApproved(votes))return fail('executive.vote','The board rejected the executive package.');
  const next=structuredClone(state), management=next.executiveManagement!;
  if(action==='release-cto')return {ok:true,state:next,record:departure(next,action,votes)};
  const cost=action==='retain-cash'?RETENTION_CENTS:action==='hire-successor'?REPLACEMENT_CENTS:0;
  const payer=next.organizations.find(o=>o.id===next.holding.organizationId)!;
  if(payer.cashCents<cost)return fail('executive.cash','The holding company cannot fund the executive package.');
  if(action==='retain-options'){
    const stake=holdingStake(next), issued=company(next)!.issuedShares;
    if(!stake||stake.shares<OPTION_NET_SHARES||stake.votingShares-OPTION_NET_SHARES<=issued/2)return fail('executive.option_reserve','The holding lacks sufficient shares to reserve the option without losing control.');
    management.optionVestQuarter=quarter+2;
  }
  let reliabilityDelta=0;
  if(cost){
    const recipient=ensurePerson(next,action==='retain-cash'?LENA:REPLACEMENT);
    payer.cashCents=moneyFromCents(payer.cashCents-cost);
    recipient.cashCents=moneyFromCents(recipient.cashCents+cost);
  }
  if(action==='hire-successor'){
    const c=company(next)!;
    reliabilityDelta=Math.min(management.lostReliability,1-c.capacity.reliability);
    c.capacity.reliability+=reliabilityDelta;
    management.lostReliability=0;management.cto='successor';
  }
  const row:ExecutiveRecord={quarter,action,costCents:cost,shares:0,reliabilityDelta,votes};
  management.history.push(row);
  return {ok:true,state:next,record:row};
}
export function executiveOptions(s:GameState){
  const actions:ExecutiveAction[]=['retain-cash','retain-options','release-cto','hire-successor'];
  return actions.map(action=>{const result=executeExecutiveAction(s,s.quarter,action);return {action,available:result.ok,reason:result.ok?'':result.issues[0]?.message??'',record:result.ok?result.record:undefined};});
}
/** Called after a quarter close; optional management is activated only on
 * tracked campaigns. Existing locked legacy plans do not gain new vetoes. */
export function advanceExecutiveManagement(state:GameState):{state:GameState;records:ExecutiveRecord[]}{
  if(!state.executiveManagement){
    if(state.quarter<4||!state.campaignIdentity||!live(state))return {state,records:[]};
    return {state:{...state,executiveManagement:{activatedQuarter:state.quarter,cto:'lena',offerQuarter:state.quarter+1,lostReliability:0,history:[]}},records:[]};
  }
  if(!live(state))return {state,records:[]};
  const next=structuredClone(state),m=next.executiveManagement!,records:ExecutiveRecord[]=[];
  if(m.cto==='lena'&&next.quarter>m.offerQuarter&&!m.history.some(r=>['retain-cash','retain-options','release-cto','offer-expired'].includes(r.action)))records.push(departure(next,'offer-expired',[]));
  if(m.optionVestQuarter!==undefined&&next.quarter>=m.optionVestQuarter){
    const owner=holdingStake(next);
    // No new shares: the binding grant uses a reserved block of existing shares.
    if(owner&&owner.shares>=OPTION_NET_SHARES&&owner.votingShares>=OPTION_NET_SHARES){
      ensurePerson(next,LENA);
      owner.shares-=OPTION_NET_SHARES;owner.votingShares-=OPTION_NET_SHARES;
      const recipient=next.ownership.find(s=>s.ownerId===LENA&&s.companyId===TARGET);
      if(recipient){recipient.shares+=OPTION_NET_SHARES;recipient.votingShares+=OPTION_NET_SHARES;}
      else next.ownership.push({ownerId:LENA,companyId:TARGET,shares:OPTION_NET_SHARES,votingShares:OPTION_NET_SHARES});
      delete m.optionVestQuarter;
      const row:ExecutiveRecord={quarter:next.quarter,action:'option-vested',costCents:0,shares:OPTION_NET_SHARES,reliabilityDelta:0,votes:[]};
      m.history.push(row);records.push(row);
    }
  }
  return {state:next,records};
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
export function isExecutiveState(v:unknown):v is ExecutiveState{
  return rec(v)&&Object.keys(v).every(k=>['activatedQuarter','cto','offerQuarter','optionVestQuarter','lostReliability','history'].includes(k))&&int(v.activatedQuarter)&&int(v.offerQuarter)&&
    ['lena','vacant','successor'].some(x=>x===v.cto)&&(v.optionVestQuarter===undefined||int(v.optionVestQuarter))&&finite(v.lostReliability)&&v.lostReliability>=0&&v.lostReliability<=.01&&Array.isArray(v.history)&&
    v.history.every(r=>rec(r)&&Object.keys(r).length===6&&int(r.quarter)&&['retain-cash','retain-options','release-cto','hire-successor','option-vested','offer-expired'].some(a=>a===r.action)&&int(r.costCents)&&int(r.shares)&&finite(r.reliabilityDelta)&&Math.abs(r.reliabilityDelta)<=.01&&Array.isArray(r.votes)&&r.votes.every(b=>rec(b)&&Object.keys(b).length===3&&typeof b.ownerId==='string'&&int(b.seats)&&b.seats>0&&typeof b.support==='boolean'));
}
export function validateExecutiveManagement(s:GameState):ValidationIssue[]{
  const m=s.executiveManagement;if(m===undefined)return [];
  const invalid=():ValidationIssue[]=>[{code:'executive.history_invalid',message:'Executive management history is invalid.'}];
  if(!isExecutiveState(m)||m.activatedQuarter<4||m.activatedQuarter>s.quarter||m.offerQuarter!==m.activatedQuarter+1)return invalid();
  let role:ExecutiveState['cto']='lena',last=m.activatedQuarter,vest:number|undefined,lost=0,answered=false;
  for(const row of m.history){
    if(row.quarter<last||row.quarter>s.quarter||row.votes.some(v=>!s.organizations.some(o=>o.id===v.ownerId))||new Set(row.votes.map(v=>v.ownerId)).size!==row.votes.length)return invalid();
    const automatic=row.action==='option-vested'||row.action==='offer-expired';
    if(automatic?row.votes.length!==0:row.votes.reduce((n,v)=>n+v.seats,0)!==BOARD_SEATS)return invalid();
    if(!automatic&&row.action!=='release-cto'&&!boardApproved(row.votes))return invalid();
    const expectedCost=row.action==='retain-cash'?RETENTION_CENTS:row.action==='hire-successor'?REPLACEMENT_CENTS:0;
    if(row.costCents!==expectedCost||row.shares!==(row.action==='option-vested'?OPTION_NET_SHARES:0))return invalid();
    if(row.action==='option-vested'){
      if(vest===undefined||row.quarter<vest||role!=='lena'||row.reliabilityDelta!==0)return invalid();vest=undefined;
    }else if(row.action==='hire-successor'){
      if(role!=='vacant'||row.reliabilityDelta<0||row.reliabilityDelta>lost+1e-9)return invalid();role='successor';lost=0;
    }else{
      if(answered||role!=='lena'||(row.action==='offer-expired'?row.quarter<=m.offerQuarter:row.quarter!==m.offerQuarter))return invalid();
      answered=true;
      if(row.action==='retain-options'){vest=row.quarter+2;if(row.reliabilityDelta!==0)return invalid();}
      else if(row.action==='retain-cash'){if(row.reliabilityDelta!==0)return invalid();}
      else{if(row.reliabilityDelta>0)return invalid();role='vacant';lost=-row.reliabilityDelta;}
    }
    last=row.quarter;
  }
  if(role!==m.cto||vest!==m.optionVestQuarter||Math.abs(lost-m.lostReliability)>1e-9)return invalid();
  // A suspended company may resume after the original offer deadline; the next close resolves the missed offer.
  const delivered=m.history.some(r=>r.action==='option-vested')?OPTION_NET_SHARES:0;
  if((s.ownership.find(o=>o.ownerId===LENA&&o.companyId===TARGET)?.shares??0)!==delivered)return invalid();
  return [];
}
