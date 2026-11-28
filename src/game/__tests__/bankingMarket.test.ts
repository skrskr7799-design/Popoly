import 'fake-indexeddb/auto';
import {describe,expect,it} from 'vitest';
import {initializeGame} from '../engine/initialize';
import {advanceQuarter} from '../engine/advanceQuarter';
import {moneyFromCents} from '../domain/money';
import {withCampaignIdentity} from '../campaign/identity';
import {bankPolicy,advanceBankingMarket,validateBankingMarket} from '../systems/bankingMarket';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION} from '../campaign/session';
import {createCampaignSave} from '../persistence/save';
import {IndexedDbCampaignSaveRepository} from '../persistence/indexedDbRepository';
import type {GameState} from '../domain/types';
const NORTH='northstar-commercial-bank',FRONTIER='frontier-development-bank';
const bank=(s:GameState,id=NORTH)=>s.lenders.find(l=>l.organizationId===id)!;
const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!;
const policy=(s:GameState,id=NORTH)=>bankPolicy(s,bank(s,id));
const fixture=()=>advanceBankingMarket(withCampaignIdentity({...initializeGame(2035),quarter:3},'scale'));
function next(s:GameState,commands:Parameters<typeof advanceQuarter>[1]={}){
 const result=advanceQuarter(s,commands);if(!result.ok)throw Error(JSON.stringify(result.issues));return result;
}
describe('banking market',()=>{
 it('activates at a tracked planning boundary without minting cash or changing contractual rates',()=>{
  const initial=withCampaignIdentity(initializeGame(2035),'scale');
  const q2=next(initial).state,q3=next(q2).state;
  expect(q2.bankingMarketEnabled).toBeUndefined();
  expect(q3.bankingMarketEnabled).toBe(true);
  expect(q3.debts.map(d=>d.quarterlyInterestRate)).toEqual(initial.debts.map(d=>d.quarterlyInterestRate));
  const opening=withCampaignIdentity({...initializeGame(2035),quarter:3},'scale'),snapshot=structuredClone(opening);
  expect(advanceBankingMarket(opening)).toEqual({...opening,bankingMarketEnabled:true});
  expect(opening).toEqual(snapshot);
  expect(advanceBankingMarket({...initializeGame(2035),quarter:3}).bankingMarketEnabled).toBeUndefined();
 });
 it('derives distinct bank balance indicators from real represented cash and principal',()=>{
  const s=fixture(),north=policy(s),frontier=policy(s,FRONTIER);
  expect(north.cashCents).toBe(org(s,NORTH).cashCents);
  expect(north.portfolioPrincipalCents).toBe(300_000_000);
  expect(frontier.portfolioPrincipalCents).toBe(1_400_000_000);
  expect(north.liquidityRatio).toBeCloseTo(25/28);
  expect(frontier.liquidityRatio).toBeCloseTo(18/32);
  expect(north.stance).toBe('expansion');
  expect(frontier.stance).toBe('normal');
  expect(north.newLendingCapacityCents).toBeLessThanOrEqual(bank(s).availableCapacityCents);
 });
 it('raises rates and thresholds when liquidity falls or represented loans become distressed',()=>{
  const healthy=fixture(),base=policy(healthy),tight=structuredClone(healthy);
  org(tight,NORTH).cashCents=moneyFromCents(100_000_000);
  const stressed=policy(tight);
  expect(stressed.stance).toBe('tight');
  expect(stressed.baseQuarterlyInterestRate).toBeGreaterThan(base.baseQuarterlyInterestRate);
  expect(stressed.minimumCreditScore).toBeGreaterThan(base.minimumCreditScore);
  expect(stressed.newLendingCapacityCents).toBeLessThan(base.newLendingCapacityCents);
  const bad=structuredClone(healthy);
  bad.debts.find(d=>d.lenderId===NORTH)!.arrearsInterestCents=moneyFromCents(1);
  expect(policy(bad).distressedRatio).toBe(1);
  expect(policy(bad).stance).toBe('restricted');
  expect(policy(bad).reserveCents).toBeGreaterThan(base.reserveCents);
  expect(policy(bad,FRONTIER)).toEqual(policy(healthy,FRONTIER));
 });
 it('uses the real opening bank policy to quote different prices and covenants for new loans',()=>{
  const healthy=fixture();bank(healthy).minimumCreditScore=300;
  const tight=structuredClone(healthy);org(tight,NORTH).cashCents=moneyFromCents(100_000_000);
  const request={requestCredit:[{borrowerId:'nodeworks',requestedPrincipalCents:200_000_000,termQuarters:8}]};
  const h=next(healthy,request),t=next(tight,request);
  const offer=(s:GameState)=>s.loanOffers.find(o=>o.id===NORTH+'-nodeworks-q3')!;
  expect(h.report.bankingPolicies?.find(p=>p.lenderId===NORTH)).toEqual(policy(healthy));
  expect(t.report.bankingPolicies?.find(p=>p.lenderId===NORTH)).toEqual(policy(tight));
  expect(offer(h.state)).toBeDefined();
  expect(offer(t.state)).toBeDefined();
  expect(offer(t.state).principalCents).toBeLessThan(offer(h.state).principalCents);
  expect(offer(t.state).quarterlyInterestRate).toBeGreaterThan(offer(h.state).quarterlyInterestRate);
  const healthyTerms=offer(h.state).covenantTerms,tightTerms=offer(t.state).covenantTerms;
  if(healthyTerms?.minimumDebtServiceCoverage===undefined||healthyTerms.maximumDebtToAnnualCashFlow===undefined||
    tightTerms?.minimumDebtServiceCoverage===undefined||tightTerms.maximumDebtToAnnualCashFlow===undefined)throw Error('Expected both quoted covenant thresholds');
  expect(tightTerms.minimumDebtServiceCoverage).toBeGreaterThan(healthyTerms.minimumDebtServiceCoverage);
  expect(tightTerms.maximumDebtToAnnualCashFlow).toBeLessThan(healthyTerms.maximumDebtToAnnualCashFlow);
  expect(t.state.debts.map(d=>d.quarterlyInterestRate)).toEqual(healthy.debts.map(d=>d.quarterlyInterestRate));
 });
 it('rejects new lending when cash is exhausted without changing old contractual instruments',()=>{
  const s=fixture();org(s,NORTH).cashCents=moneyFromCents(0);
  const result=next(s,{requestCredit:[{borrowerId:'nodeworks',requestedPrincipalCents:100_000_000,termQuarters:8}]});
  expect(policy(s).newLendingCapacityCents).toBe(0);
  expect(result.report.creditDecisions?.find(d=>d.lenderId===NORTH)?.status).toBe('rejected');
  expect(result.state.loanOffers.some(o=>o.id===NORTH+'-nodeworks-q3')).toBe(false);
  expect(result.state.debts.map(d=>d.quarterlyInterestRate)).toEqual(s.debts.map(d=>d.quarterlyInterestRate));
 });
 it('preserves a valid prior offer and committed funding even when new lending is restricted',()=>{
  const s=fixture();
  const first=next(s,{requestCredit:[{borrowerId:'nodeworks',requestedPrincipalCents:50_000_000,termQuarters:8}]});
  const offer=first.state.loanOffers.find(o=>o.id===FRONTIER+'-nodeworks-q3');
  expect(offer).toBeDefined();
  const stressed=structuredClone(first.state);
  org(stressed,FRONTIER).cashCents=moneyFromCents(offer!.principalCents+1_000_000);
  expect(policy(stressed,FRONTIER).newLendingCapacityCents).toBe(0);
  const accepted=next(stressed,{acceptLoanOffers:[{offerId:offer!.id}]});
  expect(accepted.state.loanOffers.find(o=>o.id===offer!.id)?.status).toBe('accepted');
  expect(accepted.state.debts.some(d=>d.lenderId===FRONTIER&&d.quarterlyInterestRate===offer!.quarterlyInterestRate)).toBe(true);
 });
 it('recovers underwriting capacity when real principal and cash are restored',()=>{
  const s=fixture(),stressed=structuredClone(s);
  org(stressed,NORTH).cashCents=moneyFromCents(100_000_000);
  const before=policy(stressed);
  const debt=stressed.debts.find(d=>d.lenderId===NORTH)!;
  debt.principalCents=moneyFromCents(debt.principalCents-200_000_000);
  org(stressed,NORTH).cashCents=moneyFromCents(300_000_000);
  bank(stressed).availableCapacityCents=moneyFromCents(bank(stressed).availableCapacityCents+200_000_000);
  const after=policy(stressed);
  expect(after.liquidityRatio).toBeGreaterThan(before.liquidityRatio);
  expect(after.newLendingCapacityCents).toBeGreaterThan(before.newLendingCapacityCents);
  expect(after.baseQuarterlyInterestRate).toBeLessThan(before.baseQuarterlyInterestRate);
 });
 it('version-gates activation and preserves identical bank policy through save and restore',async()=>{
  const state=fixture(),repo=new IndexedDbCampaignSaveRepository({databaseName:'banking-market'});
  const metadata={campaignId:'banking',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00.000Z',updatedAt:'2035-01-01T00:00:00.000Z'};
  expect((await createCampaignSave(state,{...metadata,simulationVersion:'0.17.0'})).ok).toBe(false);
  expect(validateBankingMarket({...state,quarter:2})).not.toEqual([]);
  const saved=await createCampaignSave(state,metadata);if(!saved.ok)throw Error(saved.error.message);
  expect((await repo.commit(saved.value)).ok).toBe(true);
  const loaded=await CampaignSession.restore('banking',repo);if(!loaded.ok)throw Error(loaded.error.message);
  expect(loaded.value.session.state).toEqual(state);
  expect(policy(loaded.value.session.state)).toEqual(policy(state));
 });
});
