import type { GameState, ValidationIssue } from '../domain/types';
import { moneyFromCents } from '../domain/money';

export const HALDEN_ID = 'halden-capital';
export const HALDEN_INITIAL_CASH = 600_000_000;
export const HALDEN_BLOCK = 500_000;
export const HALDEN_PURCHASE_PRICE = 240;
export const HALDEN_EXIT_PRICE = 280;
const FOUNDERS = 'founders-employees';
const FUND = 'regional-infrastructure-fund';
const TARGET = 'nodeworks';
export interface ActivistPurchase {
  quarter: number; sellerId: string; shares: number; costCents: number; entryCapitalCents: number;
}
const stake = (state: GameState, id: string) => state.ownership.find(s => s.companyId === TARGET && s.ownerId === id);
const org = (state: GameState, id: string) => state.organizations.find(o => o.id === id);
export function recentDistribution(state: GameState) {
  return (state.corporateHistory ?? []).some(row => row.action === 'distribute-dividend' && row.quarter <= state.quarter && row.quarter >= state.quarter - 2);
}
export function activistPosition(state: GameState) {
  const issued = state.operatingCompanies.find(c => c.organizationId === TARGET)?.issuedShares ?? 0;
  const shares = stake(state, HALDEN_ID)?.shares ?? 0;
  const fraction = issued ? shares / issued : 0;
  const satisfied = recentDistribution(state);
  return { shares, fraction, active: fraction >= .05, satisfied,
    demand: fraction < .05 ? 'watching' : satisfied ? 'cooperation' : 'distribution' } as const;
}
/** Public shareholder preferences, not secret access to operating cash. A
 * recent real distribution aligns Halden and the infrastructure fund with
 * the growth resolution; without it, Halden opposes dilution. */
export function activistVote(state: GameState, ownerId: string, action: 'subscribe-equity' | 'distribute-dividend'): boolean | undefined {
  const position = activistPosition(state);
  if (ownerId === HALDEN_ID) return action === 'distribute-dividend' || position.satisfied;
  if (ownerId === FUND && action === 'subscribe-equity' && position.active) return position.satisfied;
  return undefined;
}
/** Post-close, before the next planning report: an outside fund enters with
 * explicit external capital once. Subsequent purchases are strictly
 * cash-backed transfers. Existing minority holders accept only a premium and
 * retain founder voting shares. No purchases from Meridian or forced sale. */
export function advanceActivistInvestors(state: GameState): { state: GameState; purchase?: ActivistPurchase } {
  if (state.quarter < 4 || (!state.campaignIdentity && !state.corporateHistory?.length && !state.activistHistory?.length)) return { state };
  const company = state.operatingCompanies.find(c => c.organizationId === TARGET);
  if (!company || company.status === 'administration' || company.status === 'liquidated') return { state };
  if ((state.activistHistory ?? []).some(row => row.quarter === state.quarter)) return { state };
  const position = activistPosition(state);
  // Halden pauses accumulation after a distribution or once its target stake is reached.
  if (position.satisfied || (position.shares + HALDEN_BLOCK) / company.issuedShares > .25) return { state };
  const buyer = org(state, HALDEN_ID);
  const cost = HALDEN_BLOCK * HALDEN_PURCHASE_PRICE;
  if ((buyer?.cashCents ?? HALDEN_INITIAL_CASH) < cost) return { state };
  const sellerId = (stake(state, FUND)?.votingShares ?? 0) >= HALDEN_BLOCK ? FUND :
    (stake(state, FOUNDERS)?.votingShares ?? 0) - HALDEN_BLOCK >= 800_000 ? FOUNDERS : undefined;
  if (!sellerId || !org(state, sellerId) || !Number.isSafeInteger(org(state,sellerId)!.cashCents+cost)) return { state };
  const next = structuredClone(state);
  if (!buyer) next.organizations.push({ id: HALDEN_ID, name: 'Halden Capital', kind: 'holding', cashCents: moneyFromCents(HALDEN_INITIAL_CASH), debtCents: moneyFromCents(0), reputation: 58 });
  const purchaser = org(next,HALDEN_ID)!;
  const seller = org(next,sellerId)!;
  purchaser.cashCents = moneyFromCents(purchaser.cashCents-cost);
  seller.cashCents = moneyFromCents(seller.cashCents+cost);
  const old = stake(next,sellerId)!; old.shares-=HALDEN_BLOCK; old.votingShares-=HALDEN_BLOCK;
  const current = stake(next,HALDEN_ID);
  if (current) { current.shares+=HALDEN_BLOCK; current.votingShares+=HALDEN_BLOCK; }
  else next.ownership.push({ ownerId:HALDEN_ID,companyId:TARGET,shares:HALDEN_BLOCK,votingShares:HALDEN_BLOCK });
  const purchase: ActivistPurchase = {quarter:state.quarter,sellerId,shares:HALDEN_BLOCK,costCents:cost,entryCapitalCents:buyer?0:HALDEN_INITIAL_CASH};
  next.activistHistory=[...(next.activistHistory??[]),purchase];
  return {state:next,purchase};
}
const rec = (v:unknown):v is Record<string,unknown> => !!v&&typeof v==='object'&&!Array.isArray(v);
export function isActivistPurchase(v:unknown):v is ActivistPurchase {
  return rec(v)&&Object.keys(v).length===5&&typeof v.quarter==='number'&&Number.isSafeInteger(v.quarter)&&v.quarter>=4&&
    (v.sellerId===FOUNDERS||v.sellerId===FUND)&&v.shares===HALDEN_BLOCK&&v.costCents===HALDEN_BLOCK*HALDEN_PURCHASE_PRICE&&
    (v.entryCapitalCents===0||v.entryCapitalCents===HALDEN_INITIAL_CASH);
}
export function validateActivistHistory(state:GameState):ValidationIssue[] {
  const history=state.activistHistory;
  const invalid=():ValidationIssue[]=>[{code:'activist.history_invalid',message:'Activist investor history is invalid.'}];
  if(history===undefined)return org(state,HALDEN_ID)||stake(state,HALDEN_ID)?invalid():[];
  if(!Array.isArray(history)||!history.length||!org(state,HALDEN_ID))return invalid();
  let previous=0;
  for(const [index,row] of history.entries()){
    if(!isActivistPurchase(row)||row.quarter<=previous||row.quarter>state.quarter||!org(state,row.sellerId)||row.entryCapitalCents!==(index===0?HALDEN_INITIAL_CASH:0))return invalid();
    previous=row.quarter;
  }
  const sold=(state.corporateHistory??[]).filter(row=>row.action==='buy-halden');
  let balance=0;
  const chronology=[...history.map(p=>({quarter:p.quarter,delta:p.shares})),...sold.map(p=>({quarter:p.quarter,delta:-p.shares}))].sort((a,b)=>a.quarter-b.quarter||b.delta-a.delta);
  for(const row of chronology){balance+=row.delta;if(balance<0)return invalid();}
  // Existing creditor workouts issue new shares, but never transfer Halden's
  // shares. Liquidation preserves the shareholder ledger for its waterfall.
  const expected=history.reduce((n,p)=>n+p.shares,0)-sold.reduce((n,p)=>n+p.shares,0);
  if(expected<0||(stake(state,HALDEN_ID)?.shares??0)!==expected)return invalid();
  return [];
}
