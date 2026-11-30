import {assemblyRestricted,ASSEMBLY_MESSAGE} from './shareholderAssembly';
import { sovereignDistributionRestricted, sovereignVote } from './sovereignCapital';
import { OPTION_NET_SHARES } from './executiveManagement';
import { activistVote, HALDEN_ID, HALDEN_EXIT_PRICE } from './activistInvestors';
import type { GameState, ValidationIssue } from '../domain/types';
import { moneyFromCents } from '../domain/money';

export const SHARE_PRICE_CENTS = 200;
export const SHARE_BLOCK = 500_000;
export const CAPITAL_SUBSCRIPTION_SHARES = 500_000;
export const DIVIDEND_CENTS = 100_000_000;
export const SUBSIDIARY_RESERVE_CENTS = 300_000_000;
export type CorporateAction = 'buy-founders' | 'buy-fund' | 'sell-fund' | 'buy-halden' | 'subscribe-equity' | 'distribute-dividend';
export const CORPORATE_ACTIONS: readonly CorporateAction[] = ['buy-founders','buy-fund','sell-fund','buy-halden','subscribe-equity','distribute-dividend'];
export interface CorporateTransfer { fromId: string; toId: string; cents: number }
export interface CorporateVote { ownerId: string; votes: number; support: boolean }
export interface CorporateRecord {
  quarter: number; action: CorporateAction; shares: number;
  transfers: CorporateTransfer[]; votes: CorporateVote[];
}
export type CorporateResult = { ok: true; state: GameState; record: CorporateRecord } | { ok: false; issues: ValidationIssue[] };
const ownId = 'nodeworks';
const founders = 'founders-employees';
const fund = 'regional-infrastructure-fund';
const failure = (code: string, message: string): CorporateResult => ({ ok:false, issues:[{code,message}] });
const stake = (state: GameState, ownerId: string) => state.ownership.find(row => row.companyId === ownId && row.ownerId === ownerId);
const cash = (state: GameState, id: string) => state.organizations.find(row=>row.id===id)?.cashCents ?? 0;
const company = (state: GameState) => state.operatingCompanies.find(row=>row.organizationId===ownId);
export function hasVotingControl(state: GameState): boolean {
  const issued = company(state)?.issuedShares ?? 0;
  return issued > 0 && (stake(state,state.holding.organizationId)?.votingShares ?? 0) > issued / 2;
}
function financiallyClear(state: GameState) {
  return !(state.operatingPayables ?? []).some(p=>p.entityId===ownId && p.outstandingAmountCents>0) &&
    !state.debts.some(d=>d.borrowerId===ownId && ((d.arrearsInterestCents??0)>0 || (d.arrearsPrincipalCents??0)>0 || d.paymentStatus==='defaulted' || d.covenantStatus==='breached'));
}
function ballot(state: GameState, action: CorporateAction): CorporateVote[] {
  if(action!=='subscribe-equity' && action!=='distribute-dividend') return [];
  return state.ownership.filter(s=>s.companyId===ownId && s.votingShares>0).map(s=>({
    ownerId:s.ownerId,votes:s.votingShares,
    support:s.ownerId===state.holding.organizationId || (sovereignVote(state,s.ownerId,action) ?? activistVote(state,s.ownerId,action) ?? (action==='subscribe-equity' ? s.ownerId===founders : s.ownerId===fund && financiallyClear(state))),
  }));
}
/** A single negotiated block or shareholder resolution per quarter. The first
 * pass deliberately preserves controlling ownership until multi-company
 * governance can represent loss of control. No exchange or fictitious liquidity. */
export function executeCorporateAction(state: GameState, quarter: number, action: CorporateAction): CorporateResult {
  if(!CORPORATE_ACTIONS.includes(action) || quarter!==state.quarter) return failure('corporate.stale','This corporate action is stale or invalid.');
  const target=company(state), holding=state.holding.organizationId;
  if(!target || target.status==='administration' || target.status==='liquidated' || !hasVotingControl(state)) return failure('corporate.control','Corporate actions require an operating subsidiary under voting control.');
  if((state.corporateHistory??[]).some(row=>row.quarter===quarter)) return failure('corporate.limit','A corporate action has already been executed this quarter.');
  if(!state.organizations.some(o=>o.id===founders) || !state.organizations.some(o=>o.id===fund)) return failure('corporate.counterparty','The corporate counterparties are unavailable.');
  if((action==='subscribe-equity'||action==='distribute-dividend')&&assemblyRestricted(state))return failure('corporate.assembly',ASSEMBLY_MESSAGE);
  if(action==='distribute-dividend'&&sovereignDistributionRestricted(state))return failure('sovereign.distribution_restricted','The sovereign strategic agreement temporarily prohibits NodeWorks dividends.');
  const next=structuredClone(state);
  const nextCompany=company(next)!;
  const transfers:CorporateTransfer[]=[];
  const votes=ballot(state,action);
  let shares=0;
  const transfer=(fromId:string,toId:string,cents:number) => transfers.push({fromId,toId,cents});
  const move=(from:string,to:string,count:number) => {
    const seller=stake(next,from)!;
    seller.shares-=count; seller.votingShares-=count;
    const buyer=stake(next,to);
    if(buyer){buyer.shares+=count;buyer.votingShares+=count;}
    else next.ownership.push({ownerId:to,companyId:ownId,shares:count,votingShares:count});
  };
  if(action==='buy-founders' || action==='buy-fund' || action==='sell-fund' || action==='buy-halden'){
    const from=action==='sell-fund'?holding:action==='buy-founders'?founders:action==='buy-halden'?HALDEN_ID:fund;
    const to=action==='sell-fund'?fund:holding;
    shares=SHARE_BLOCK;
    const price=action==='buy-halden'?HALDEN_EXIT_PRICE:SHARE_PRICE_CENTS;
    if((stake(state,from)?.votingShares??0)<shares) return failure('corporate.shares','The seller does not have enough voting shares.');
    if(cash(state,to)<shares*price) return failure('corporate.cash','The buyer does not have enough cash for this block.');
    move(from,to,shares);transfer(to,from,shares*price);
  } else {
    const yes=votes.filter(v=>v.support).reduce((sum,v)=>sum+v.votes,0);
    // Two-thirds for a directed equity issue, simple majority for dividend.
    if(action==='subscribe-equity'?yes*3<target.issuedShares*2:yes*2<=target.issuedShares) return failure('corporate.vote','The shareholder resolution did not receive enough votes.');
    if(action==='subscribe-equity'){
      shares=CAPITAL_SUBSCRIPTION_SHARES;
      if(cash(state,holding)<shares*SHARE_PRICE_CENTS) return failure('corporate.cash','The buyer does not have enough cash for this block.');
      nextCompany.issuedShares+=shares;
      const buyer=stake(next,holding)!; buyer.shares+=shares;buyer.votingShares+=shares;
      transfer(holding,ownId,shares*SHARE_PRICE_CENTS);
    } else {
      if(!financiallyClear(state) || cash(state,ownId)-DIVIDEND_CENTS<SUBSIDIARY_RESERVE_CENTS) return failure('corporate.reserve','Distribution requires cleared obligations and a USD 3m subsidiary cash reserve.');
      const owners=state.ownership.filter(s=>s.companyId===ownId && s.shares>0).sort((a,b)=>a.ownerId.localeCompare(b.ownerId));
      let allocated=0;
      // Integer-cent pro rata allocation, deterministic remainder to last owner.
      owners.forEach((s,i)=>{
        const cents=i===owners.length-1?DIVIDEND_CENTS-allocated:Number(BigInt(DIVIDEND_CENTS)*BigInt(s.shares)/BigInt(target.issuedShares));
        allocated+=cents;if(cents>0) transfer(ownId,s.ownerId,cents);
      });
    }
  }
  if(next.executiveManagement?.optionVestQuarter !== undefined && (stake(next,holding)?.votingShares ?? 0) - OPTION_NET_SHARES <= nextCompany.issuedShares / 2) return failure('executive.option_reserve','The holding lacks sufficient shares to reserve the option without losing control.');
  if(!hasVotingControl(next)) return failure('corporate.control_loss','This pass does not permit voluntary loss of voting control.');
  for(const row of transfers){
    const from=next.organizations.find(o=>o.id===row.fromId),to=next.organizations.find(o=>o.id===row.toId);
    if(!from||!to||from.cashCents<row.cents||!Number.isSafeInteger(to.cashCents+row.cents)) return failure('corporate.cash','The transfer cannot be funded by the legal entity.');
    from.cashCents=moneyFromCents(from.cashCents-row.cents);to.cashCents=moneyFromCents(to.cashCents+row.cents);
  }
  const record:CorporateRecord={quarter,action,shares,transfers,votes};
  next.corporateHistory=[...(next.corporateHistory??[]),record];
  return {ok:true,state:next,record};
}
export function corporateOptions(state:GameState) {
  return CORPORATE_ACTIONS.map(action=>{
    const result=executeCorporateAction(state,state.quarter,action);
    return {action,available:result.ok,reason:result.ok?'':result.issues[0]?.message??'',record:result.ok?result.record:undefined};
  });
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function isCorporateRecord(value:unknown):value is CorporateRecord {
  return rec(value)&&Object.keys(value).length===5&&integer(value.quarter)&&value.quarter>0&&
    CORPORATE_ACTIONS.some(a=>a===value.action)&&integer(value.shares)&&Array.isArray(value.transfers)&&
    value.transfers.every(t=>rec(t)&&Object.keys(t).length===3&&typeof t.fromId==='string'&&typeof t.toId==='string'&&integer(t.cents)&&t.cents>0)&&
    Array.isArray(value.votes)&&value.votes.every(v=>rec(v)&&Object.keys(v).length===3&&typeof v.ownerId==='string'&&integer(v.votes)&&typeof v.support==='boolean');
}
export function validateCorporateHistory(state:GameState):ValidationIssue[]{
  const history=state.corporateHistory;
  if(history===undefined)return [];
  const invalid=():ValidationIssue[]=>[{code:'corporate.history_invalid',message:'Corporate transaction history is invalid.'}];
  if(!Array.isArray(history))return invalid();
  let last=0;
  const ids=new Set(state.organizations.map(o=>o.id));
  const holding=state.holding.organizationId;
  for(const row of history){
    if(!isCorporateRecord(row)||row.quarter<=last||row.quarter>state.quarter||row.transfers.some(t=>!ids.has(t.fromId)||!ids.has(t.toId)||t.fromId===t.toId)||row.votes.some(v=>!ids.has(v.ownerId)))return invalid();
    const resolution=row.action==='subscribe-equity'||row.action==='distribute-dividend';
    if(resolution&&assemblyRestricted(state,row.quarter))return invalid();
    if(resolution!==Boolean(row.votes.length)||new Set(row.votes.map(v=>v.ownerId)).size!==row.votes.length)return invalid();
    const total=row.transfers.reduce((sum,t)=>sum+t.cents,0);
    if(row.action==='distribute-dividend'){
      if(row.shares!==0||total!==DIVIDEND_CENTS||row.transfers.some(t=>t.fromId!==ownId)||new Set(row.transfers.map(t=>t.toId)).size!==row.transfers.length)return invalid();
      const ordered=row.votes.slice().sort((a,b)=>a.ownerId.localeCompare(b.ownerId));
      const all=ordered.reduce((sum,v)=>sum+v.votes,0);
      if(!Number.isSafeInteger(all)||all<=0)return invalid();
      let allocated=0;
      for(const [i,v] of ordered.entries()){
        const expected=i===ordered.length-1?DIVIDEND_CENTS-allocated:Number(BigInt(DIVIDEND_CENTS)*BigInt(v.votes)/BigInt(all));
        allocated+=expected;
        if((row.transfers.find(t=>t.toId===v.ownerId)?.cents??0)!==expected)return invalid();
      }
      if(row.transfers.some(t=>!ordered.some(v=>v.ownerId===t.toId)))return invalid();
    }else{
      const expectedFrom=row.action==='sell-fund'?fund:holding;
      const expectedTo=row.action==='buy-founders'?founders:row.action==='buy-fund'?fund:row.action==='sell-fund'?fund:row.action==='buy-halden'?HALDEN_ID:ownId;
      // Secondary sales transfer cash opposite to shares.
      const actualTo=row.action==='sell-fund'?holding:expectedTo;
      if(row.shares!==SHARE_BLOCK||row.transfers.length!==1||total!==row.shares*(row.action==='buy-halden'?HALDEN_EXIT_PRICE:SHARE_PRICE_CENTS)||row.transfers[0]?.fromId!==expectedFrom||row.transfers[0]?.toId!==actualTo)return invalid();
    }
    if(resolution){
      if(row.votes.some(v=>v.votes<=0)||!row.votes.some(v=>v.ownerId===holding&&v.support))return invalid();
      const all=row.votes.reduce((sum,v)=>sum+v.votes,0),yes=row.votes.filter(v=>v.support).reduce((sum,v)=>sum+v.votes,0);
      if(!Number.isSafeInteger(all)||!all||(row.action==='subscribe-equity'?yes*3<all*2:yes*2<=all))return invalid();
    }
    last=row.quarter;
  }
  return [];
}
