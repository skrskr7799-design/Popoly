import {worldForecasts} from '../systems/worldForecast';
import {storyThreads} from '../systems/storyThreads';
import {narrativeIntelligence} from '../systems/narrativeIntelligence';
import {rivalPublicationId} from '../news/projectNews';
/// <reference types="node" />
import {mandatePressure,mandateStatus,type Mandate} from '../systems/corporateMandates';
import {boardBallot,boardApproved} from '../systems/executiveManagement';
import {executeCorporateAction,hasVotingControl,type CorporateAction} from '../systems/corporateOwnership';
import {RIVAL_LOAN_ID,RIVAL_CREDIT_RATE} from '../systems/rivalCredit';
import {getPublicCharacters,maraCompetitionQuarter,kestrelPolicy} from '../systems/characters';
import {counterRisk} from '../systems/commercialRisk';
import {inspectionContext} from '../systems/inspectionContext';
import {acquisitionEntryQuarter,acquisitionReadiness,VELA_ID} from '../systems/acquisitions';
import {tenderTerms} from '../systems/competitiveTender';
import {projectNews} from '../news/projectNews';
import {intelligenceEvidence} from '../systems/marketIntelligence';
import {rivalOperatingFlows,rivalPublicSignals} from '../systems/rivalEconomy';
import {rivalCrisisPhase} from '../systems/rivalCrisis';
import {describe,it,expect} from 'vitest';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION,isCampaignSimulationCompatible} from '../campaign/session';
import {advanceQuarter,validateCommands,type QuarterCommands} from '../engine/advanceQuarter';
import {getDilemma,type Dilemma} from '../systems/dilemmas';
import {decisionPreview} from '../systems/dilemmaPreview';
import {GRID_EXPANSION_COST_CENTS,gridExpansionReason} from '../systems/gridExpansion';
import {equipmentInvestmentEstimate,pendingEquipmentMW} from '../systems/equipmentInvestment';
import {rivalPosture,type RivalPosture} from '../systems/rivalStrategy';
import {calculateEffectiveCapacityMW} from '../systems/economy';
import {getRenewalOpportunities} from '../systems/renewalOpportunities';
import {quantaFollowOn} from '../systems/quantaForge';
import {validateGameState} from '../domain/invariants';
import {createCampaignSave,serializeCampaignSave} from '../persistence/save';
import {loadCampaignSave} from '../persistence/load';
import type {GameState} from '../domain/types';
import type {QuarterReport} from '../systems/quarterReport';
import {mkdirSync,writeFileSync} from 'node:fs';

const seeds=[1,7,11,19,42,73,99,127,255,511,1024,2035];
const policies=['cash','growth','resilience'] as const;
type Policy=typeof policies[number];
const horizon=24;
const own=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks')!;
const cash=(s:GameState)=>s.organizations.filter(o=>o.id===s.holding.organizationId||o.id==='nodeworks').reduce((sum,o)=>sum+o.cashCents,0);
const ops=(r:QuarterReport)=>r.companies.find(c=>c.companyId==='nodeworks')!.operations;
const closeScore=(r:QuarterReport)=>ops(r).operatingCashContributionCents-(r.dilemmaOutcome?.costCents??0);

function plan(state:GameState,policy:Policy):QuarterCommands{
 let commands:QuarterCommands={};
 const add=(candidate:QuarterCommands)=>{if(validateCommands(state,candidate).length===0)commands=candidate;};
 // Use public expiring agreements, not the customer's confidential price ceiling.
 for(const opportunity of getRenewalOpportunities(state).filter(x=>x.customerId==='asterion-ai'&&x.companyId==='nodeworks')){
  const contract=own(state).contracts.find(c=>c.id===opportunity.contractId)!;
  const offer=contract.renewalCounteroffer;
  const renewal=offer?.expiresQuarter===state.quarter?{contractId:contract.id,offeredPriceCentsPerMWQuarter:offer.priceCentsPerMWQuarter,offeredWorkloadMW:offer.workloadMW,termQuarters:offer.termQuarters,acceptCounteroffer:true}:{contractId:contract.id,offeredPriceCentsPerMWQuarter:Math.round(contract.priceCentsPerMWQuarter*.95),offeredWorkloadMW:contract.workloadMW,termQuarters:4};
  add({...commands,contractRenewals:[...(commands.contractRenewals??[]),renewal]});
 }
 const event=getDilemma(state);
 if(event){
  const order=choices(state,event,policy);
  for(const id of [...order,event.defaultChoice]){
   if(!event.choices.some(c=>c.id===id))continue;
   const next={...commands,dilemmaResponse:{eventId:event.id,choiceId:id}};
   if(!validateCommands(state,next).length){commands=next;break;}
  }
 }
 const cap=own(state).capacity;
 const initiatives=policy==='growth'&&state.quarter<=8?['negotiate-firm-power','capacity-expansion-phase-i','secure-equipment-allocation']:policy==='resilience'&&state.quarter<=12&&cap.reliability<.995?['resilience-security-program']:[];
 for(const id of initiatives){
  if(id==='negotiate-firm-power'&&(state.regionalMarkets[0]?.immediateFirmPowerHeadroomMW??0)<2)continue;
  if(id==='capacity-expansion-phase-i'&&cap.installedITMW>=30)continue;
  if(id==='secure-equipment-allocation'&&cap.commissionedEquipmentMW>=30)continue;
  add({...commands,launchInitiatives:[...(commands.launchInitiatives??[]),id]});
 }
 return commands;
}
function choices(state:GameState,event:Dilemma,policy:Policy):string[]{
 if(event.family==='substation-outage'){
  if(policy==='cash')return ['wait','curtail','reserve'];
  if(policy==='resilience')return ['curtail','reserve','wait'];
  return ['reserve','curtail','wait'];
 }
 if(event.family==='grid-inspection')return policy==='cash'?['defer','repair']:['repair','defer'];
 if(event.family==='sla-premium'||event.family==='sla-bargain'){
  if(policy==='cash')return ['decline'];
  return event.choices.map(c=>({id:c.id,p:decisionPreview(state,event,c.id)})).sort((a,b)=>{
   const value=(x:typeof a)=>x.p?.kind==='sla'?(policy==='resilience'?x.p.downsideDeltaCents??x.p.netDeltaCents:x.p.netDeltaCents):0;
   return value(b)-value(a);
  }).map(x=>x.id);
 }
 if(event.family.startsWith('exclusive-'))return policy==='cash'?['decline']:policy==='growth'?['counter',...event.choices.filter(c=>c.id.startsWith('accept-')).map(c=>c.id),'decline']:[...event.choices.filter(c=>c.id.startsWith('accept-')).map(c=>c.id),'decline'];
 if(event.family==='quanta-offer')return policy==='cash'?['decline']:policy==='growth'||quantaFollowOn(state)?['full','pilot','decline']:['pilot','decline'];
 if(event.family==='quanta-recovery')return policy==='cash'?['salvage','abandon']:['rework','salvage','abandon'];
 if(event.family==='equipment-window')return policy==='growth'?['reserve','decline']:['decline'];
 return [event.defaultChoice];
}
interface Observation {seed:number;quarter:number;policy:Policy;choice:string;cashScore:number;deliveryMW:number;creditsCents:number;leadership:number;costCents:number;nextCashCents:number; followUpQuarters:number; fourQuarterCashCents:number; equipmentMW:number; fixedWorkloadMW:number; extended?:{quarters:number; cashCents:number; recordedBookNetAssetsCents:number; effectiveMW:number}}
interface Witness {seen:number;feasible:number;cashWins:number;deliveryWins:number;pareto:number; longCashWins:number; equipmentWins:number;cashWitness?:Observation;deliveryWitness?:Observation;longCashWitness?:Observation;equipmentWitness?:Observation; eightQuarterCashWins?:number; eightQuarterAssetWins?:number; eightQuarterCapacityWins?:number; eightQuarterWitness?:Observation}
const observations:Record<string,Witness>={};
const failures:Array<{seed:number;policy:Policy;quarter:number;codes:string[]}>=[];
let branchCount=0;
const correctedObservations:Record<string,Witness>={};
let correctedBranchCount=0;
const tunedObservations:Record<string,Witness>={};
let tunedBranchCount=0;
function auditChoices(state:GameState,policy:Policy,event:Dilemma,corrected=false,strictFollowUp=false){
 const tuned=state.outageBalanceVersion===1;
 const stats=tuned?tunedObservations:corrected?correctedObservations:observations;
 const common:QuarterCommands=corrected?financialPlan(state,policy,'combined'):{};
 const candidates:Observation[]=[];
 for(const choice of event.choices){
  const key=event.family+':'+choice.id;
  const counter=stats[key]??(stats[key]={seen:0,feasible:0,cashWins:0,deliveryWins:0,pareto:0,longCashWins:0,equipmentWins:0});
  counter.seen++;
  const commands={...(corrected?{workloadDecisions:common.workloadDecisions,contractRenewals:common.contractRenewals}:{}),dilemmaResponse:{eventId:event.id,choiceId:choice.id}};
  if(validateCommands(state,commands).length)continue;
  const result=advanceQuarter(state,commands);
  if(tuned)tunedBranchCount++;else if(corrected)correctedBranchCount++;else branchCount++;
  if(!result.ok){failures.push({seed:state.seed,policy,quarter:state.quarter,codes:result.issues.map(x=>x.code)});continue;}
  counter.feasible++;
  let follow=result.state,followUpQuarters=0;
  // Same public-data policy for the next three quarters; delayed investment
  // effects are not assessed solely from the initial quarter's cash expense.
  for(let i=0;i<3;i++){
   if(own(follow).status==='liquidated')break;
   const next=advanceQuarter(follow,corrected?financialPlan(follow,policy,'combined'):plan(follow,policy));
   if(!next.ok){if(strictFollowUp)failures.push({seed:state.seed,policy,quarter:follow.quarter,codes:next.issues.map(x=>x.code)});break;}
   follow=next.state;followUpQuarters++;
  }
  let extended:Observation['extended'];
  if(strictFollowUp&&(event.family==='quanta-offer'||event.family==='quanta-recovery'||event.family==='equipment-window'||event.family.startsWith('exclusive-'))&&followUpQuarters===3){
   let later=follow,quarters=4;
   for(let i=0;i<4;i++){
    if(own(later).status==='liquidated')break;
    const next=advanceQuarter(later,disciplinedPlan(later));
    if(!next.ok){failures.push({seed:state.seed,policy,quarter:later.quarter,codes:next.issues.map(x=>x.code)});break;}
    later=next.state;quarters++;
   }
   const value=financeSnapshot(later);
   extended={quarters,cashCents:cash(later),recordedBookNetAssetsCents:value.recordedBookNetAssetsCents,effectiveMW:value.effectiveMW};
  }
  candidates.push({extended,seed:state.seed,quarter:state.quarter,policy,choice:choice.id,cashScore:closeScore(result.report),deliveryMW:ops(result.report).deliveredWorkloadMW,creditsCents:ops(result.report).serviceCreditCents,leadership:result.report.dilemmaOutcome?.leadership??0,costCents:result.report.dilemmaOutcome?.costCents??0,nextCashCents:cash(result.state),followUpQuarters,fourQuarterCashCents:cash(follow),equipmentMW:own(follow).capacity.commissionedEquipmentMW,fixedWorkloadMW:own(follow).contracts.filter(c=>c.flexibility==='contracted').reduce((n,c)=>n+c.workloadMW,0)});
 }
 for(const row of candidates){
  const item=stats[event.family+':'+row.choice]!;
  const rivals=candidates.filter(c=>c.choice!==row.choice);
  if(!rivals.length)continue;
  if(rivals.every(c=>row.cashScore>c.cashScore)){item.cashWins++;item.cashWitness??=row;}
  if(rivals.every(c=>row.deliveryMW>c.deliveryMW+1e-7)){item.deliveryWins++;item.deliveryWitness??=row;}
  if(row.followUpQuarters===3&&rivals.every(c=>c.followUpQuarters===3)){
   if(rivals.every(c=>row.fourQuarterCashCents>c.fourQuarterCashCents)){item.longCashWins++;item.longCashWitness??=row;}
   if(rivals.every(c=>row.equipmentMW>c.equipmentMW+1e-7)){item.equipmentWins++;item.equipmentWitness??=row;}
  }
  if(row.extended?.quarters===8&&rivals.every(c=>c.extended?.quarters===8)){
   const x=row.extended;
   if(rivals.every(c=>x.cashCents>c.extended!.cashCents)){item.eightQuarterCashWins=(item.eightQuarterCashWins??0)+1;item.eightQuarterWitness??=row;}
   if(rivals.every(c=>x.recordedBookNetAssetsCents>c.extended!.recordedBookNetAssetsCents)){item.eightQuarterAssetWins=(item.eightQuarterAssetWins??0)+1;item.eightQuarterWitness??=row;}
   if(rivals.every(c=>x.effectiveMW>c.extended!.effectiveMW+1e-7)){item.eightQuarterCapacityWins=(item.eightQuarterCapacityWins??0)+1;item.eightQuarterWitness??=row;}
  }
  if(!rivals.some(c=>c.cashScore>=row.cashScore&&c.deliveryMW>=row.deliveryMW-1e-7&&c.creditsCents<=row.creditsCents&&c.leadership<=row.leadership&&
   (c.cashScore>row.cashScore||c.deliveryMW>row.deliveryMW+1e-7||c.creditsCents<row.creditsCents||c.leadership<row.leadership)))item.pareto++;
 }
}

function run(seed:number,policy:Policy,audit:boolean){
 const session=CampaignSession.start({seed,eventRulesVersion:1,ambition:policy==='cash'?'bottleneck':policy==='growth'?'scale':'resilience'});
 let settled=0,revenueCents=0,creditsCents=0,commitmentsCents=0,redirectedMW=0;
 let terminal='horizon';
 for(let n=0;n<horizon;n++){
  const state=session.state;
  if(own(state).status==='liquidated'){terminal='liquidated';break;}
  const event=getDilemma(state);
  if(audit&&event)auditChoices(state,policy,event);
  const result=session.advance(plan(state,policy));
  if(!result.ok){
   terminal=result.issues.map(x=>x.code).join(',');
   if(audit)failures.push({seed,policy,quarter:state.quarter,codes:result.issues.map(x=>x.code)});
   break;
  }
  const next=result.state,o=ops(result.report);
  const violations=validateGameState(next);
  if(violations.length&&audit)failures.push({seed,policy,quarter:state.quarter,codes:violations.map(x=>x.code)});
  if(audit&&(next.quarter!==state.quarter+1||o.grossRevenueCents!==o.revenueCents+o.serviceCreditCents))failures.push({seed,policy,quarter:state.quarter,codes:['audit.accounting_or_chronology']});
  settled++;revenueCents+=o.revenueCents;creditsCents+=o.serviceCreditCents;commitmentsCents+=result.report.projectCashCommitmentCents??0;redirectedMW+=result.report.dilemmaOutcome?.exclusiveDecision?.redirectedMW??0;
 }
 const state=session.state;
 return {seed,policy,settled,terminal,cashCents:cash(state),revenueCents,creditsCents,commitmentsCents,redirectedMW,state};
}

describe('F8B campaign balance audit',()=>{
 it('runs 36 campaign trajectories and evaluates feasible alternatives from actual reached states',async()=>{
  const rows=[];
  for(const seed of seeds)for(const policy of policies){
   const result=run(seed,policy,true);
   const {state,...row}=result;rows.push(row);
   // Round-trip completed histories including rule flags and news records.
   const save=await createCampaignSave(state,{campaignId:'audit-'+seed+'-'+policy,simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
   if(!save.ok)failures.push({seed,policy,quarter:state.quarter,codes:[save.error.code]});
   else {
    const loaded=await loadCampaignSave(serializeCampaignSave(save.value),{isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true});
    if(!loaded.ok)failures.push({seed,policy,quarter:state.quarter,codes:[loaded.error.code]});
    else expect(loaded.value.state).toEqual(state);
   }
  }
  const report={seeds,policies,horizon,rows,settledQuarters:rows.reduce((n,r)=>n+r.settled,0),branchCount,observations,failures};
  mkdirSync('audit-results',{recursive:true});
  writeFileSync('audit-results/f8b-balance.json',JSON.stringify(report,null,2));
  console.log('F8B_BALANCE_SUMMARY',JSON.stringify({settledQuarters:report.settledQuarters,branchCount,failures,choices:Object.keys(observations).length}));
  expect(failures).toEqual([]);
  expect(rows.reduce((n,r)=>n+r.settled,0)).toBeGreaterThanOrEqual(36*8);
  expect(branchCount).toBeGreaterThan(0);
 },120_000);
 it('replays the same policy and seed without changes to state or aggregate results',()=>{
  for(const policy of policies)expect(run(42,policy,false)).toEqual(run(42,policy,false));
 },60_000);
});


// Separate the effects of utilization and commercial policy; do not replace
// the original 36-trajectory baseline or compare different seeds.
const financialModes=['baseline','utilization','price-hold','combined','tuned'] as const;
type FinancialMode=typeof financialModes[number];
function financialPlan(state:GameState,policy:Policy,mode:FinancialMode):QuarterCommands{
 const base=plan(state,policy);
 let commands=base;
 if(mode==='price-hold'||mode==='combined'||mode==='tuned'){
  // Keep existing nominal terms, rather than compound an automatic 5% discount.
  // Binding counteroffers are still accepted as offered, and rejection remains possible.
  const revised={...commands,contractRenewals:commands.contractRenewals?.map(r=>{
   const c=own(state).contracts.find(c=>c.id===r.contractId);
   return c&&!r.acceptCounteroffer?{...r,offeredPriceCentsPerMWQuarter:c.priceCentsPerMWQuarter}:r;
  })};
  if(!validateCommands(state,revised).length)commands=revised;
 }
 if(mode==='utilization'||mode==='combined'||mode==='tuned'){
  const company=own(state);
  const desiredWorkloadMW=Math.min(calculateEffectiveCapacityMW(company),company.contracts.reduce((n,c)=>n+c.workloadMW,0));
  const revised={...commands,workloadDecisions:[{companyId:company.organizationId,desiredWorkloadMW}]};
  if(!validateCommands(state,revised).length)commands=revised;
 }
 return commands;
}
function financeSnapshot(s:GameState){
 const group=new Set([s.holding.organizationId,'nodeworks']);
 const debts=s.debts.filter(d=>group.has(d.borrowerId));
 const principalCents=debts.reduce((n,d)=>n+d.principalCents,0);
 const interestArrearsCents=debts.reduce((n,d)=>n+(d.arrearsInterestCents??0),0);
 // Principal arrears are already included in outstanding principal.
 const principalArrearsCents=debts.reduce((n,d)=>n+(d.arrearsPrincipalCents??0),0);
 const payablesCents=(s.operatingPayables??[]).filter(p=>group.has(p.entityId)).reduce((n,p)=>n+p.outstandingAmountCents,0);
 const holdingCashCents=s.organizations.find(o=>o.id===s.holding.organizationId)!.cashCents;
 const operatingCashCents=s.organizations.find(o=>o.id==='nodeworks')!.cashCents;
 const bookAssetsCents=(s.assets??[]).filter(a=>group.has(a.ownerId)&&a.disposedQuarter===undefined).reduce((n,a)=>n+a.bookValueCents,0);
 const realizableAssetsCents=(s.assets??[]).filter(a=>group.has(a.ownerId)&&a.disposedQuarter===undefined).reduce((n,a)=>n+a.realizableValueCents,0);
 return {holdingCashCents,operatingCashCents,principalCents,interestArrearsCents,principalArrearsCents,payablesCents,bookAssetsCents,realizableAssetsCents,
  cashLessLiabilitiesCents:holdingCashCents+operatingCashCents-principalCents-interestArrearsCents-payablesCents,
  recordedBookNetAssetsCents:holdingCashCents+operatingCashCents+bookAssetsCents-principalCents-interestArrearsCents-payablesCents,
  recordedLiquidationNetAssetsCents:holdingCashCents+operatingCashCents+realizableAssetsCents-principalCents-interestArrearsCents-payablesCents,
  effectiveMW:calculateEffectiveCapacityMW(own(s)),equipmentMW:own(s).capacity.commissionedEquipmentMW,plannedMW:own(s).deliveredWorkloadMW,
  reliability:own(s).capacity.reliability,contractMW:own(s).contracts.reduce((n,c)=>n+c.workloadMW,0),status:own(s).status??'operating'};
}
describe('F8B financial diagnostic',()=>{
 it('isolates workload management and renewal pricing while reconciling legal-entity cash',()=>{
  const rows=[];
  const problems:Array<{seed:number;policy:Policy;mode:FinancialMode;quarter:number;code:string}>=[];
  for(const seed of [1,11,42,99,511,2035])for(const policy of policies)for(const mode of financialModes){
   const session=CampaignSession.start({seed,eventRulesVersion:1,...(mode==='tuned'?{outageBalanceVersion:1 as const}:{}),ambition:policy==='cash'?'bottleneck':policy==='growth'?'scale':'resilience'});
   const initial=financeSnapshot(session.state);
   const trace=[];
   let terminal='horizon';
   for(let n=0;n<horizon;n++){
    const opening=session.state;
    if(own(opening).status==='liquidated'){terminal='liquidated';break;}
    if(mode==='combined'||mode==='tuned'){const event=getDilemma(opening);if(event)auditChoices(opening,policy,event,true);}
    const commands=financialPlan(opening,policy,mode);
    const result=session.advance(commands);
    if(!result.ok){
     terminal=result.issues.map(i=>i.code).join(',');
     problems.push({seed,policy,mode,quarter:opening.quarter,code:terminal});
     break;
    }
    const o=ops(result.report),closing=financeSnapshot(result.state);
    const bridges=result.report.entityCashBridges.filter(b=>b.organizationId==='nodeworks'||b.organizationId===opening.holding.organizationId).map(b=>{
     // Financing includes principal receipts. Replace accrued operating costs
     // with actual payments to reconstruct cash, without double-counting them.
     const expected=b.openingCashCents+b.operatingCashContributionCents-b.interestPaidCents+b.interestIncomeCents+b.financingCashFlowCents+b.investmentCashFlowCents+(b.operatingPayablesAccruedCents??0)-(b.operatingPayablesPaidCents??0);
     const finalCash=result.state.organizations.find(x=>x.id===b.organizationId)!.cashCents;
     const error=b.closingCashCents-expected;
     if(error!==0||b.closingCashCents-b.openingCashCents!==b.netCashChangeCents)problems.push({seed,policy,mode,quarter:opening.quarter,code:'cash_bridge_mismatch:'+b.organizationId});
     // Later automatic systems can change the balance. Keep this delta visible
     // rather than silently forcing a quarter report to equal the final state.
     return {...b,bridgeErrorCents:error,postBridgeCashChangeCents:finalCash-b.closingCashCents};
    });
    trace.push({quarter:opening.quarter,...closing,deliveredMW:o.deliveredWorkloadMW,revenueCents:o.revenueCents,creditsCents:o.serviceCreditCents,operatingContributionCents:o.operatingCashContributionCents,energyCostCents:o.energyCostCents,nonEnergyCostCents:o.nonEnergyOperatingCostCents,projectCommitmentsCents:result.report.projectCashCommitmentCents??0,renewals:result.report.contractRenewals??[],event:result.report.dilemmaOutcome?.eventId,choice:result.report.dilemmaOutcome?.choiceId,bridges});
   }
   rows.push({seed,policy,mode,initial,final:financeSnapshot(session.state),settled:trace.length,terminal,trace});
  }
  const report={rows,problems,correctedObservations,correctedBranchCount,tunedObservations,tunedBranchCount,branchFailures:failures,settledQuarters:rows.reduce((n,r)=>n+r.settled,0)};
  mkdirSync('audit-results',{recursive:true});
  writeFileSync('audit-results/f8b-finance.json',JSON.stringify(report));
  console.log('F8B_FINANCE_SUMMARY',JSON.stringify({trajectories:rows.length,settledQuarters:report.settledQuarters,problems:problems.slice(0,30),problemCount:problems.length,correctedBranchCount,tunedBranchCount}));
  expect(problems).toEqual([]);
  expect(failures).toEqual([]);
  expect(correctedBranchCount).toBeGreaterThan(0);
  expect(tunedBranchCount).toBeGreaterThan(0);
  expect(rows).toHaveLength(90);
 },180_000);
});


// Long-run paired policy experiment. Both policies can use actual available
// auctions; only the investment discipline differs. No hidden bid or risk roll.
function disciplinedPlan(state:GameState):QuarterCommands{
 const base=financialPlan(state,'growth','combined'),company=own(state),cap=company.capacity;
 const pending=pendingEquipmentMW(state);
 const demand=company.contracts.reduce((n,c)=>n+c.workloadMW,0);
 const market=state.regionalMarkets[0];
 const event=getDilemma(state);
 const {launchInitiatives:unused,...rest}=base;
 void unused;
 let commands:QuarterCommands=rest;
 const add=(id:string)=>{const next={...commands,launchInitiatives:[...(commands.launchInitiatives??[]),id]};if(!validateCommands(state,next).length)commands=next;};
 const estimate=equipmentInvestmentEstimate(state,6,120_000_000);
 const gap=estimate?.remainingEquipmentGapMW??0;
 if(event?.family==='quanta-offer'||event?.family==='equipment-window'){
  const worthwhile=gap>0&&(estimate?.incrementalContributionCents??0)>0;
  const selected=event.family==='equipment-window'?(worthwhile?'reserve':'decline'):
   !worthwhile?'decline':gap<=2?'pilot':'full';
  for(const choiceId of [selected,'decline']){
   const next={...commands,dilemmaResponse:{eventId:event.id,choiceId}};
   if(event.choices.some(c=>c.id===choiceId)&&!validateCommands(state,next).length){commands=next;break;}
  }
 }
 // Preserve the actual constrained grid: buy new firm rights only if
 // currently offered and useful. No assumed future regional supply.
 if(market&&market.immediateFirmPowerHeadroomMW>=2&&cap.gridAllocationMW<=Math.min(cap.installedITMW,cap.operationalLimitMW,cap.commissionedEquipmentMW+pending)&&demand>=calculateEffectiveCapacityMW(company)-.5)add('negotiate-firm-power');
 if(Math.min(cap.installedITMW,cap.operationalLimitMW)<Math.min(cap.gridAllocationMW,cap.commissionedEquipmentMW+pending)&&demand>=calculateEffectiveCapacityMW(company)-.5)add('capacity-expansion-phase-i');
 if(gap>0&&estimate&&estimate.incrementalContributionCents>0&&!(commands.dilemmaResponse?.choiceId==='reserve'&&event?.family==='equipment-window')&&!(event?.family==='quanta-offer'&&['pilot','full'].includes(commands.dilemmaResponse?.choiceId??'')))add('secure-equipment-allocation');
 if(cap.reliability<.99&&state.quarter<=12)add('resilience-security-program');
 return commands;
}
const investmentModes=['growth','disciplined','grid-disciplined'] as const;
async function investmentMatrix(seedSet:readonly number[],expanded=false){
  const rows=[];
  const problems:Array<{seed:number;mode:string;quarter:number;codes:string[]}> = [];
  for(const seed of seedSet)for(const mode of investmentModes){
   const session=CampaignSession.start({seed,eventRulesVersion:1,outageBalanceVersion:1,assetLedgerVersion:1,...(expanded?{decisionBalanceVersion:1 as const,exclusiveTierVersion:1 as const}:{}),...(mode==='grid-disciplined'?{gridExpansionVersion:1 as const}:{}),ambition:'scale'});
   const initial=financeSnapshot(session.state);
   const trace=[];
   const sampledFamilies=new Set<string>();
   let terminal='horizon';
   let redirectedMW=0;
   for(let n=0;n<40;n++){
    let opening=session.state;
    if(own(opening).status==='liquidated'){terminal='liquidated';break;}
    const auction=opening.economicIntegration?.auction;
    // Highest published bid, not a peek at the rival's private bid.
    const auctions:string[]=[];
    if(auction&&auction.closedQuarter===undefined&&auction.openedQuarter===opening.quarter){
     const bid=session.executeIntegrationAuction(opening.quarter,'high');
     auctions.push(bid.ok?'integration:high':'integration:unavailable');
     opening=session.state;
    }
    const energy=opening.energyMarket?.auction;
    if(energy&&energy.closedQuarter===undefined&&energy.openedQuarter===opening.quarter){
     const bid=session.executeEnergy(opening.quarter,'bid-high');
     auctions.push(bid.ok?'energy:high':'energy:unavailable');
     opening=session.state;
    }
    let gridContributionCents=0;
    if(mode==='grid-disciplined'&&!gridExpansionReason(opening)&&own(opening).capacity.gridAllocationMW<=Math.min(own(opening).capacity.installedITMW,own(opening).capacity.operationalLimitMW,own(opening).capacity.commissionedEquipmentMW+pendingEquipmentMW(opening))&&cash(opening)>GRID_EXPANSION_COST_CENTS*2){
     const before=opening;
     const r=session.executeEnergy(opening.quarter,'expand-grid');
     if(r.ok){gridContributionCents=GRID_EXPANSION_COST_CENTS;opening=session.state;
      if(expanded){const entityCash=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!.cashCents;
       if(entityCash(before,'nodeworks')-entityCash(opening,'nodeworks')!==gridContributionCents||entityCash(opening,'solara-grid')-entityCash(before,'solara-grid')!==gridContributionCents||opening.regionalMarkets[0]?.availablePowerMW!==before.regionalMarkets[0]?.availablePowerMW)problems.push({seed,mode,quarter:opening.quarter,codes:['audit.grid_transfer']});
      }
     }
     else problems.push({seed,mode,quarter:opening.quarter,codes:r.issues.map(i=>i.code)});
    }
    // Sample the first reachable event of each family per grid trajectory.
    // Keep the sample bounded; choice comparisons remain four-quarter estimates.
    if(expanded&&mode==='grid-disciplined'){
     const event=getDilemma(opening);
     if(event){
      const tech=event.family==='quanta-offer'||event.family==='equipment-window';
      const useful=tech&&(equipmentInvestmentEstimate(opening,6,85_000_000)?.incrementalContributionCents??0)>0;
      const commercial=event.family.startsWith('exclusive-');
      const offerChoice=event.choices.find(c=>c.id.startsWith('accept-'));
      const preview=commercial&&offerChoice?decisionPreview(opening,event,offerChoice.id):undefined;
      const room=preview?.kind==='exclusive'&&preview.revenueBreakEvenPossible;
      const key=event.family+(commercial?':'+(opening.exclusiveOffer?.packageId??'standard')+(room?':room':':constrained'):tech?(useful?':useful':':constrained'):'');
      if(!sampledFamilies.has(key)){sampledFamilies.add(key);auditChoices(opening,'growth',event,true,true);}
     }
    }
    const commands=mode!=='growth'?disciplinedPlan(opening):financialPlan(opening,'growth','combined');
    const r=session.advance(commands);
    if(!r.ok){terminal='engine-error';problems.push({seed,mode,quarter:opening.quarter,codes:r.issues.map(x=>x.code)});break;}
    redirectedMW+=r.report.dilemmaOutcome?.exclusiveDecision?.redirectedMW??0;
    if(expanded){
     const o=ops(r.report);
     if(r.state.quarter!==opening.quarter+1||o.grossRevenueCents!==o.revenueCents+o.serviceCreditCents)problems.push({seed,mode,quarter:opening.quarter,codes:['audit.accounting_or_chronology']});
     for(const b of r.report.entityCashBridges.filter(b=>b.organizationId==='nodeworks'||b.organizationId===opening.holding.organizationId)){
      const expected=b.openingCashCents+b.operatingCashContributionCents-b.interestPaidCents+b.interestIncomeCents+b.financingCashFlowCents+b.investmentCashFlowCents+(b.operatingPayablesAccruedCents??0)-(b.operatingPayablesPaidCents??0);
      if(b.closingCashCents!==expected||b.closingCashCents-b.openingCashCents!==b.netCashChangeCents)problems.push({seed,mode,quarter:opening.quarter,codes:['audit.cash_bridge:'+b.organizationId]});
     }
    }
    const closing=financeSnapshot(r.state),cap=own(r.state).capacity;
    const violations=validateGameState(r.state);
    if(violations.length)problems.push({seed,mode,quarter:opening.quarter,codes:violations.map(x=>x.code)});
    trace.push({quarter:opening.quarter,...closing,gridMW:cap.gridAllocationMW,installedITMW:cap.installedITMW,operationalLimitMW:cap.operationalLimitMW,pendingEquipmentMW:pendingEquipmentMW(r.state),deliveredMW:ops(r.report).deliveredWorkloadMW,contributionCents:ops(r.report).operatingCashContributionCents,creditsCents:ops(r.report).serviceCreditCents,commitmentsCents:r.report.projectCashCommitmentCents??0,choice:r.report.dilemmaOutcome?.choiceId,event:r.report.dilemmaOutcome?.family,initiatives:commands.launchInitiatives??[],auctions,gridContributionCents,regionalSupplyMW:r.state.regionalMarkets[0]?.availablePowerMW,gridProjects:r.state.gridExpansionProjects??[]});
   }
   if(expanded){
    const state=session.state;
    const save=await createCampaignSave(state,{campaignId:'acceptance-'+seed+'-'+mode,simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
    if(!save.ok)problems.push({seed,mode,quarter:state.quarter,codes:[save.error.code]});
    else {
     const loaded=await loadCampaignSave(serializeCampaignSave(save.value),{isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true});
     if(!loaded.ok)problems.push({seed,mode,quarter:state.quarter,codes:[loaded.error.code]});
     else {try{expect(loaded.value.state).toEqual(state);}catch{problems.push({seed,mode,quarter:state.quarter,codes:['audit.save_roundtrip_mismatch']});}}
    }
   }
   rows.push({seed,mode,initial,final:financeSnapshot(session.state),settled:trace.length,terminal,redirectedMW,trace});
  }
  return {assetLedgerVersion:1,rows,problems,settledQuarters:rows.reduce((n,r)=>n+r.settled,0)};
}
describe('F8B long-horizon investment audit',()=>{
 it('compares matched 40-quarter growth, disciplined and grid-investment trajectories',async()=>{
  const report=await investmentMatrix(seeds),{rows,problems}=report;
  mkdirSync('audit-results',{recursive:true});
  writeFileSync('audit-results/f8b-investment.json',JSON.stringify(report));
  console.log('F8B_INVESTMENT_SUMMARY',JSON.stringify({trajectories:rows.length,settledQuarters:report.settledQuarters,problems:problems.slice(0,20)}));
  expect(problems).toEqual([]);
  expect(rows).toHaveLength(36);
  expect(report.settledQuarters).toBeGreaterThanOrEqual(36*8);
  expect(rows.some(r=>r.mode==='grid-disciplined'&&r.trace.some(t=>t.gridContributionCents>0))).toBe(true);
 },180_000);
});


// 100 unique, reproducible seeds including the original twelve. Each shard
// has 25 seeds; all three policies run on every seed. The normal test suite
// retains the smaller regression matrix. The CI matrix runs only this test.
const acceptanceSeeds=[...new Set([...seeds,...Array.from({length:100},(_,i)=>i+1)])].slice(0,100);
const shardText=process.env.POPOLY_BALANCE_SHARD;
it.skipIf(shardText===undefined)('expanded acceptance shard',async()=>{
 const shard=Number(shardText);
 expect(Number.isInteger(shard)&&shard>=0&&shard<4).toBe(true);
 expect(new Set(acceptanceSeeds).size).toBe(100);
 const selected=acceptanceSeeds.slice(shard*25,(shard+1)*25);
 const report=await investmentMatrix(selected,true);
 const eventCounts:Record<string,number>={};
 for(const row of report.rows)for(const t of row.trace)if(t.event&&t.choice){
  const key=t.event+':'+t.choice;
  eventCounts[key]=(eventCounts[key]??0)+1;
 }
 const evidence={...report,decisionBalanceVersion:1,exclusiveTierVersion:1,shard,seeds:selected,policies:investmentModes,horizon:40,eventCounts,
  sampledChoices:tunedObservations,sampledBranches:tunedBranchCount,branchFailures:failures};
 mkdirSync('audit-results',{recursive:true});
 writeFileSync('audit-results/f8b-acceptance-'+shard+'.json',JSON.stringify(evidence));
 console.log('F8B_ACCEPTANCE_SUMMARY',JSON.stringify({shard,seeds:selected,trajectories:report.rows.length,settledQuarters:report.settledQuarters,sampledBranches:tunedBranchCount,problems:report.problems.slice(0,20),branchFailures:failures.slice(0,20)}));
 expect(report.rows).toHaveLength(75);
 expect(report.problems).toEqual([]);
 expect(failures).toEqual([]);
 expect(report.rows.every(r=>r.settled===40||r.terminal==='liquidated')).toBe(true);
 expect(tunedBranchCount).toBeGreaterThan(0);
},300_000);


describe('F8C early rival finance comparison',()=>{
 it('compares funded opening with legacy late activation across the same twelve seeds',()=>{
  const rows=[],problems:Array<{seed:number;mode:string;quarter:number;codes:string[]}>=[];
  for(const seed of seeds)for(const mode of ['legacy','early'] as const){
   const session=CampaignSession.start({seed,ambition:'scale',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,exclusiveTierVersion:1,assetLedgerVersion:1,gridExpansionVersion:1,...(mode==='early'?{earlyRivalVersion:1 as const}:{})});
   const trace=[];
   for(let i=0;i<24;i++){
    let opening=session.state;
    if(own(opening).status==='liquidated')break;
    const auction=opening.economicIntegration?.auction;
    if(auction&&auction.closedQuarter===undefined&&auction.openedQuarter===opening.quarter){
     // Alternate passing and bidding by seed, not by the hidden rival bid.
     session.executeIntegrationAuction(opening.quarter,seed%2===0?'high':'pass');
     opening=session.state;
    }
    const result=session.advance(disciplinedPlan(opening));
    if(!result.ok){problems.push({seed,mode,quarter:opening.quarter,codes:result.issues.map(x=>x.code)});break;}
    const s=result.state,rival=s.actors.find(a=>a.organizationId==='kestrel-compute')!,firm=s.organizations.find(o=>o.id==='kestrel-compute')!,market=s.regionalMarkets[0]!;
    const issues=validateGameState(s);
    if(issues.length)problems.push({seed,mode,quarter:s.quarter,codes:issues.map(x=>x.code)});
    const ledger=s.rivalEconomy,settlement=ledger?.history.at(-1);
    trace.push({quarter:s.quarter,cashCents:firm.cashCents,arrearsCents:ledger?.arrearsCents??null,settlement: settlement?.quarter===s.quarter?settlement:null,capacityMW:rival.hiddenMetrics.effectiveCapacityMW,workloadMW:rival.hiddenMetrics.currentWorkloadMW,priceCents:rival.hiddenMetrics.priceCentsPerMWQuarter,regionalSupplyMW:market.availablePowerMW,committedMW:market.committedPowerMW,firmHeadroomMW:market.immediateFirmPowerHeadroomMW,playerCashCents:cash(s),playerEffectiveMW:calculateEffectiveCapacityMW(own(s)),rivalOrders:s.equipmentOrders.filter(o=>o.buyerId==='kestrel-compute').map(o=>({id:o.id,status:o.status,placedQuarter:o.placedQuarter,deliveryQuarter:o.deliveryQuarter})),auction:s.economicIntegration?.auction??null});
   }
   rows.push({seed,mode,settled:trace.length,trace});
  }
  const report={rows,problems,settledQuarters:rows.reduce((n,r)=>n+r.settled,0)};
  mkdirSync('audit-results',{recursive:true});
  writeFileSync('audit-results/f8c-rival-finance.json',JSON.stringify(report));
  console.log('F8C_RIVAL_FINANCE',JSON.stringify({trajectories:rows.length,settledQuarters:report.settledQuarters,problems:problems.slice(0,20)}));
  expect(problems).toEqual([]);
  expect(rows).toHaveLength(24);
  expect(rows.every(r=>r.settled===24)).toBe(true);
  expect(rows.some(r=>r.mode==='early'&&r.trace.some(t=>t.quarter<14&&t.settlement?.orderId))).toBe(true);
  expect(rows.filter(r=>r.mode==='early').every(r=>r.trace.every(t=>t.settlement!==null))).toBe(true);
 },180_000);
});


describe('F8C competitive posture comparison',()=>{
 it('compares fixed seed postures against their matching opening-finance controls',()=>{
  const selected:number[]=[];
  const postures=['scale','capital','technology'] as const;
  for(const posture of postures){
   const group=Array.from({length:100},(_,i)=>i+1).filter(seed=>rivalPosture({seed,rivalStrategyVersion:1})===posture).slice(0,6);
   expect(group).toHaveLength(6);selected.push(...group);
  }
  const rows=[],problems:Array<{seed:number;mode:string;quarter:number;codes:string[]}>=[];
  for(const seed of selected)for(const mode of ['control','posture','paid-power'] as const){
   const session=CampaignSession.start({seed,ambition:'scale',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,exclusiveTierVersion:1,assetLedgerVersion:1,gridExpansionVersion:1,earlyRivalVersion:1,...(mode!=='control'?{rivalStrategyVersion:1 as const}:{}),...(mode==='paid-power'?{rivalPowerVersion:1 as const}:{})});
   const trace=[];
   const posture:RivalPosture=rivalPosture({seed,rivalStrategyVersion:1})!;
   for(let i=0;i<24;i++){
    let opening=session.state;
    if(own(opening).status==='liquidated')break;
    const auction=opening.economicIntegration?.auction;
    if(auction&&auction.closedQuarter===undefined&&auction.openedQuarter===opening.quarter){
     session.executeIntegrationAuction(opening.quarter,seed%2===0?'medium':'pass');
     opening=session.state;
    }
    // Same publicly observable bottleneck investment rule in both cohorts.
    if(!gridExpansionReason(opening)&&own(opening).capacity.gridAllocationMW<=Math.min(own(opening).capacity.installedITMW,own(opening).capacity.operationalLimitMW,own(opening).capacity.commissionedEquipmentMW+pendingEquipmentMW(opening))&&cash(opening)>GRID_EXPANSION_COST_CENTS*2){
     const purchase=session.executeEnergy(opening.quarter,'expand-grid');
     if(purchase.ok)opening=session.state;
    }
    const result=session.advance(disciplinedPlan(opening));
    if(!result.ok){problems.push({seed,mode,quarter:opening.quarter,codes:result.issues.map(x=>x.code)});break;}
    const s=result.state,rival=s.actors.find(a=>a.organizationId==='kestrel-compute')!,firm=s.organizations.find(o=>o.id==='kestrel-compute')!,market=s.regionalMarkets[0]!;
    const customer=s.actors.find(a=>a.organizationId==='asterion-ai')!.hiddenMetrics;
    const issues=validateGameState(s);
    if(issues.length)problems.push({seed,mode,quarter:s.quarter,codes:issues.map(x=>x.code)});
    const allocated=[customer.nodeworksFlexibleMW??0,customer.kestrelFlexibleMW??0,customer.otherFlexibleMW??0];
    const demand=customer.flexibleDemandMW??0;
    const served=allocated.reduce((n,mw)=>n+mw,0);
    // Controls have no explicit shortage field; reconstruct their unmet demand.
    // Revised allocation independently records the residual from its dispatch loop.
    const unserved=mode!=='control'?customer.unservedFlexibleMW:Math.max(0,demand-served);
    if(unserved===undefined||!Number.isFinite(unserved)||unserved<0||allocated.some(mw=>!Number.isFinite(mw)||mw<0)||Math.abs(served+unserved-demand)>1e-6||allocated[2]!>(customer.otherProviderCapacityMW??0)+1e-6||allocated[1]!>(rival.hiddenMetrics.effectiveCapacityMW??0)+1e-6)problems.push({seed,mode,quarter:s.quarter,codes:['audit.flexible_demand']});
    const settlement=s.rivalEconomy!.history.at(-1)!;
    trace.push({quarter:s.quarter,cashCents:firm.cashCents,arrearsCents:s.rivalEconomy!.arrearsCents,settlement,capacityMW:rival.hiddenMetrics.effectiveCapacityMW,workloadMW:rival.hiddenMetrics.currentWorkloadMW,reliability:rival.hiddenMetrics.reliability,priceCents:rival.hiddenMetrics.priceCentsPerMWQuarter,regionalSupplyMW:market.availablePowerMW,committedMW:market.committedPowerMW,firmHeadroomMW:market.immediateFirmPowerHeadroomMW,playerCashCents:cash(s),playerEffectiveMW:calculateEffectiveCapacityMW(own(s)),nodeworksFlexibleMW:customer.nodeworksFlexibleMW,kestrelFlexibleMW:customer.kestrelFlexibleMW,otherFlexibleMW:customer.otherFlexibleMW,flexibleDemandMW:demand,unservedFlexibleMW:unserved,paidReservedPowerMW:rival.hiddenMetrics.paidReservedPowerMW??0,auctionReservedPowerMW:rival.hiddenMetrics.auctionReservedPowerMW??0,auction:s.economicIntegration?.auction??null});
   }
   rows.push({seed,mode,posture,settled:trace.length,trace});
  }
  const report={rows,problems,settledQuarters:rows.reduce((n,r)=>n+r.settled,0)};
  mkdirSync('audit-results',{recursive:true});
  writeFileSync('audit-results/f8c-rival-strategy.json',JSON.stringify(report));
  console.log('F8C_RIVAL_STRATEGY',JSON.stringify({trajectories:rows.length,settledQuarters:report.settledQuarters,problems:problems.slice(0,20)}));
  expect(problems).toEqual([]);
  expect(rows).toHaveLength(54);
  expect(rows.every(r=>r.settled===24)).toBe(true);
  expect(rows.some(r=>r.mode==='posture'&&r.posture==='technology'&&r.trace.some(t=>(t.settlement.maintenanceCostCents??0)>0))).toBe(true);
  expect(rows.filter(r=>r.mode!=='control'&&r.posture!=='technology').every(r=>r.trace.every(t=>t.settlement.maintenanceCostCents===0))).toBe(true);
  expect(rows.some(r=>r.mode==='paid-power'&&r.trace.some(t=>(t.settlement.firmPowerCostCents??0)>0))).toBe(true);
  expect(rows.filter(r=>r.mode==='paid-power').every(r=>r.trace.every(t=>t.settlement.firmPowerCostCents!==undefined))).toBe(true);
 },180_000);
});


describe('F8C controlled crisis comparison',()=>{
 it('compares the same six seeds under normal and stressed market conditions',async()=>{
  const selected:number[]=[];
  for(const posture of ['scale','capital','technology'] as const)selected.push(...Array.from({length:100},(_,i)=>i+1).filter(seed=>rivalPosture({seed,rivalStrategyVersion:1})===posture).slice(0,2));
  const rows=[],problems:Array<{seed:number;mode:string;quarter:number;codes:string[]}>=[];
  for(const seed of selected)for(const mode of ['normal-control','normal-workout','shock-control','shock-workout'] as const){
   let state=CampaignSession.start({seed,ambition:'scale',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,exclusiveTierVersion:1,assetLedgerVersion:1,gridExpansionVersion:1,earlyRivalVersion:1,rivalStrategyVersion:1,rivalPowerVersion:1,...(mode.endsWith('workout')?{rivalCrisisVersion:1 as const}:{})}).state;
   const trace=[];
   const normalPrice=state.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh;
   for(let i=0;i<16;i++){
    if(own(state).status==='liquidated')break;
    // Controlled test-only exogenous energy shock, not an authored game event.
    // Both competitors and the player face the same input. Restore the reference
    // price after one period, then let ordinary market dynamics take over.
    if(mode.startsWith('shock')&&i<2){state=structuredClone(state);state.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=i===0?25000 as typeof normalPrice:normalPrice;}
    const result=advanceQuarter(state,disciplinedPlan(state));
    if(!result.ok){problems.push({seed,mode,quarter:state.quarter,codes:result.issues.map(x=>x.code)});break;}
    state=result.state;
    const firm=state.organizations.find(o=>o.id==='kestrel-compute')!,rival=state.actors.find(a=>a.organizationId==='kestrel-compute')!,row=state.rivalEconomy!.history.at(-1)!;
    const issues=validateGameState(state);
    if(issues.length)problems.push({seed,mode,quarter:state.quarter,codes:issues.map(x=>x.code)});
    trace.push({quarter:state.quarter,phase:rivalCrisisPhase(state),cashCents:firm.cashCents,arrearsCents:state.rivalEconomy!.arrearsCents,capacityMW:rival.hiddenMetrics.effectiveCapacityMW,workloadMW:rival.hiddenMetrics.currentWorkloadMW,priceCents:rival.hiddenMetrics.priceCentsPerMWQuarter,playerCashCents:cash(state),settlement:row});
   }
   if(mode.endsWith('workout')){
    const save=await createCampaignSave(state,{campaignId:'crisis-'+seed+'-'+mode,simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
    if(!save.ok)problems.push({seed,mode,quarter:state.quarter,codes:[save.error.code]});
    else{const loaded=await loadCampaignSave(serializeCampaignSave(save.value),{isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true});if(!loaded.ok)problems.push({seed,mode,quarter:state.quarter,codes:[loaded.error.code]});else expect(loaded.value.state).toEqual(state);}
   }
   rows.push({seed,mode,posture:rivalPosture(state),settled:trace.length,playerStatus:own(state).status,trace});
  }
  const report={rows,problems,settledQuarters:rows.reduce((n,r)=>n+r.settled,0)};
  mkdirSync('audit-results',{recursive:true});writeFileSync('audit-results/f8c-rival-crisis.json',JSON.stringify(report));
  console.log('F8C_RIVAL_CRISIS',JSON.stringify({trajectories:rows.length,settledQuarters:report.settledQuarters,problems:problems.slice(0,20)}));
  expect(problems).toEqual([]);expect(rows).toHaveLength(24);
  expect(rows.every(r=>r.settled===16||r.playerStatus==='liquidated')).toBe(true);
  expect(rows.some(r=>r.mode==='shock-workout'&&r.trace.some(t=>t.phase==='workout'))).toBe(true);
  expect(rows.some(r=>r.mode==='shock-workout'&&r.trace.some(t=>t.settlement.crisisOpening==='workout'&&t.phase==='normal'))).toBe(true);
 },180_000);
});


describe('F8C constrained capital audit',()=>{
 it('compares six matched scale seeds with and without expansion credit',()=>{
  const selected=Array.from({length:100},(_,i)=>i+1).filter(seed=>rivalPosture({seed,rivalStrategyVersion:1})==='scale').slice(0,6);
  const rows=[],problems:Array<{seed:number;mode:string;quarter:number;codes:string[]}>=[];
  for(const seed of selected)for(const mode of ['self-funded','credit'] as const){
   let state=CampaignSession.start({seed,ambition:'scale',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,exclusiveTierVersion:1,assetLedgerVersion:1,gridExpansionVersion:1,earlyRivalVersion:1,rivalStrategyVersion:1,rivalPowerVersion:1,rivalCrisisVersion:1,...(mode==='credit'?{rivalCreditVersion:1 as const}:{})}).state;
   // Matched controlled market: one extra already-uncommitted MW is offered
   // immediately so the earlier Boreal auction does not exhaust both MW.
   state=structuredClone(state);
   state.regionalMarkets[0]!.immediateFirmPowerHeadroomMW=3;
   const trace=[];
   for(let i=0;i<16;i++){
    if(own(state).status==='liquidated')break;
    // Identical public energy input algorithm for both groups, based on
    // their represented opening service (before the policies diverge).
    // Controlled sensitivity, not an authored energy event.
    if(i<2){
     state=structuredClone(state);
     const m=state.regionalMarkets[0]!,a=state.actors.find(a=>a.organizationId==='kestrel-compute')!.hiddenMetrics;
     // Same full-utilization sensitivity in both arms, before the decision.
     a.currentWorkloadMW=a.effectiveCapacityMW;
     const flows=rivalOperatingFlows(state),margin=i===0?-230_000_000:40_000_000;
     const work=Math.min(a.currentWorkloadMW??0,a.effectiveCapacityMW??0);
     if(work>0)m.referenceEnergyPriceCentsPerMWh=Math.max(1,Math.round((flows.receiptsCents-flows.externalCostsDueCents-margin)/(work*m.quarterHours))) as typeof m.referenceEnergyPriceCentsPerMWh;
    }else if(i===2){state=structuredClone(state);state.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=7200 as GameState['regionalMarkets'][number]['referenceEnergyPriceCentsPerMWh'];}
    const result=advanceQuarter(state,i<2?{}:disciplinedPlan(state));
    if(!result.ok){problems.push({seed,mode,quarter:state.quarter,codes:result.issues.map(x=>x.code)});break;}
    state=result.state;
    const firm=state.organizations.find(o=>o.id==='kestrel-compute')!,bank=state.organizations.find(o=>o.id==='northstar-commercial-bank')!,rival=state.actors.find(a=>a.organizationId==='kestrel-compute')!,row=state.rivalEconomy!.history.at(-1)!;
    const issues=validateGameState(state);
    if(issues.length)problems.push({seed,mode,quarter:state.quarter,codes:issues.map(x=>x.code)});
    trace.push({quarter:state.quarter,settlement:row,rivalCashCents:firm.cashCents,rivalDebtCents:firm.debtCents,bankCashCents:bank.cashCents,bankCapacityCents:state.lenders.find(l=>l.organizationId===bank.id)?.availableCapacityCents,capacityMW:rival.hiddenMetrics.effectiveCapacityMW,loan:state.debts.find(d=>d.id===RIVAL_LOAN_ID)??null,playerCashCents:cash(state)});
   }
   rows.push({seed,mode,settled:trace.length,playerStatus:own(state).status,trace});
  }
  const report={rows,problems,settledQuarters:rows.reduce((n,r)=>n+r.settled,0)};
  mkdirSync('audit-results',{recursive:true});writeFileSync('audit-results/f8c-rival-credit.json',JSON.stringify(report));
  const draws=rows.filter(r=>r.mode==='credit'&&r.trace.some(t=>(t.settlement.creditDrawCents??0)>0));
  console.log('F8C_RIVAL_CREDIT',JSON.stringify({trajectories:rows.length,settledQuarters:report.settledQuarters,draws:draws.map(r=>r.seed),problems:problems.slice(0,20)}));
  expect(draws.length).toBeGreaterThan(0);
  expect(problems).toEqual([]);expect(rows).toHaveLength(12);
  expect(rows.every(r=>r.settled===16||r.playerStatus==='liquidated')).toBe(true);
  expect(rows.filter(r=>r.mode==='self-funded').every(r=>r.trace.every(t=>t.loan===null))).toBe(true);
 },180_000);
});


describe('F8C distressed capital comparison',()=>{
 it('compares credit, restructuring and disposal under matched controlled stress and ordinary markets',async()=>{
  const selected=Array.from({length:100},(_,i)=>i+1).filter(seed=>rivalPosture({seed,rivalStrategyVersion:1})==='scale').slice(0,6);
  const modes=['credit','restructure','disposal'] as const;
  const scenarios=['ordinary','temporary-distress','persistent-distress'] as const;
  type DistressTrace={
   quarter:number;settlement:import('../systems/rivalEconomy').RivalSettlement;
   phase:ReturnType<typeof rivalCrisisPhase>;cashCents:number;debtCents:number;
   loan:GameState['debts'][number]|null;capacityMW:number|undefined;workloadMW:number|undefined;
   regionalSupplyMW:number;committedMW:number;headroomMW:number;playerMW:number;
   playerCashCents:number;bankCashCents:number;supplierCashCents:number;energyPrice:number;
  };
  type DistressRow={seed:number;mode:typeof modes[number];scenario:typeof scenarios[number];settled:number;playerStatus:GameState['operatingCompanies'][number]['status'];trace:DistressTrace[]};
  const rows:DistressRow[]=[],problems:Array<{seed:number;mode:string;scenario:string;quarter:number;codes:string[]}>=[];
  const rival=(s:GameState)=>s.actors.find(a=>a.organizationId==='kestrel-compute')!.hiddenMetrics;
  const org=(s:GameState,id:string)=>s.organizations.find(o=>o.id===id)!;
  const loan=(s:GameState)=>s.debts.find(d=>d.id===RIVAL_LOAN_ID);
  const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
  for(const seed of selected)for(const scenario of scenarios){
   const inputs:Array<{price:number;work?:number}>=[];
   const pairTrace:Record<string,Array<{quarter:number;state:GameState}>>={};
   for(const mode of modes){
    let state=CampaignSession.start({seed,ambition:'scale',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,exclusiveTierVersion:1,assetLedgerVersion:1,gridExpansionVersion:1,earlyRivalVersion:1,rivalStrategyVersion:1,rivalPowerVersion:1,rivalCrisisVersion:1,rivalCreditVersion:1,...(mode!=='credit'?{rivalRestructureVersion:1 as const}:{}),...(mode==='disposal'?{rivalDisposalVersion:1 as const}:{})}).state;
    if(scenario!=='ordinary')state.regionalMarkets[0]!.immediateFirmPowerHeadroomMW=3;
    const trace:DistressTrace[]=[],snapshots:Array<{quarter:number;state:GameState}>=[];
    let firstSale=false;
    for(let i=0;i<16;i++){
     if(own(state).status==='liquidated')break;
     if(scenario!=='ordinary'&&i<7){
      state=structuredClone(state);
      const market=state.regionalMarkets[0]!,a=rival(state);
      // Only the reference arm determines the exogenous controlled input.
      // Other arms receive exactly the same price and workload target.
      if(mode==='credit'){
       const work=a.effectiveCapacityMW??24;
       a.currentWorkloadMW=work;
       const flows=rivalOperatingFlows(state),d=loan(state);
       let margin=i===0?120_000_000-org(state,'kestrel-compute').cashCents:i===1?40_000_000:-100_000_000;
       if(scenario==='temporary-distress'&&i>=2){
        const p=d?.principalCents??0,scheduled=d?.scheduledPrincipalCentsPerQuarter??0;
        if(i===2)margin=-org(state,'kestrel-compute').cashCents+scheduled+Math.round(p*RIVAL_CREDIT_RATE)-1_000_000;
        else if(i===3)margin=0;
        else if(i===4&&d){
         const interest=Math.max(0,(d.arrearsInterestCents??0)+Math.round(p*RIVAL_CREDIT_RATE)-org(state,'kestrel-compute').cashCents)+Math.round(p*RIVAL_CREDIT_RATE);
         const oldDue=Math.min(p,(d.arrearsPrincipalCents??0)+2*scheduled);
         const newDue=Math.ceil(p/((d.maturityQuarter??state.quarter)+3-state.quarter));
         margin=Math.round(1.5*(interest+(oldDue+newDue)/2));
        }else margin=40_000_000;
       }
       inputs[i]={price:Math.max(1,Math.round((flows.receiptsCents-flows.externalCostsDueCents-margin)/(work*market.quarterHours))),work};
      }
      const input=inputs[i];
      if(!input){problems.push({seed,mode,scenario,quarter:state.quarter,codes:['audit.reference_missing']});break;}
      market.referenceEnergyPriceCentsPerMWh=input.price as typeof market.referenceEnergyPriceCentsPerMWh;
      a.currentWorkloadMW=Math.min(input.work??0,a.effectiveCapacityMW??0);
     }else if(scenario!=='ordinary'&&i===7){
      state=structuredClone(state);state.regionalMarkets[0]!.referenceEnergyPriceCentsPerMWh=7200 as GameState['regionalMarkets'][number]['referenceEnergyPriceCentsPerMWh'];
     }
     const result=advanceQuarter(state,scenario!=='ordinary'&&i<7?{}:disciplinedPlan(state));
     if(!result.ok){problems.push({seed,mode,scenario,quarter:state.quarter,codes:result.issues.map(x=>x.code)});break;}
     state=result.state;
     const row=state.rivalEconomy!.history.at(-1)!,market=state.regionalMarkets[0]!,firm=org(state,'kestrel-compute'),issues=validateGameState(state);
     if(issues.length)problems.push({seed,mode,scenario,quarter:state.quarter,codes:issues.map(x=>x.code)});
     const history=state.rivalEconomy!.history;
     const drawn=history.reduce((n,x)=>n+(x.creditDrawCents??0),0),paid=history.reduce((n,x)=>n+(x.bankPrincipalPaidCents??0),0);
     if(firm.debtCents!==drawn-paid||history.filter(x=>(x.restructuredPrincipalCents??0)>0).length>1||new Set(history.filter(x=>x.soldOrderId).map(x=>x.soldOrderId)).size!==history.filter(x=>x.soldOrderId).length)problems.push({seed,mode,scenario,quarter:state.quarter,codes:['audit.distress_debt_or_title']});
     if(row.soldOrderId&&!firstSale){
      firstSale=true;
      const reference=pairTrace.restructure?.find(x=>x.quarter===state.quarter)?.state;
      const p=row.saleProceedsCents??0;
      if(!reference||p<=0||total(state)!==total(reference)||firm.cashCents-org(reference,'kestrel-compute').cashCents!==p||org(reference,'silicon-vein').cashCents-org(state,'silicon-vein').cashCents!==p||market.availablePowerMW!==reference.regionalMarkets[0]!.availablePowerMW||market.committedPowerMW!==reference.regionalMarkets[0]!.committedPowerMW-2||market.immediateFirmPowerHeadroomMW!==reference.regionalMarkets[0]!.immediateFirmPowerHeadroomMW+2||own(state).capacity.gridAllocationMW!==own(reference).capacity.gridAllocationMW||rival(state).effectiveCapacityMW!==((rival(reference).effectiveCapacityMW??0)-2))problems.push({seed,mode,scenario,quarter:state.quarter,codes:['audit.sale_transfer']});
     }
     if(mode==='restructure')snapshots.push({quarter:state.quarter,state:structuredClone(state)});
     trace.push({quarter:state.quarter,settlement:row,phase:rivalCrisisPhase(state),cashCents:firm.cashCents,debtCents:firm.debtCents,loan:loan(state)??null,capacityMW:rival(state).effectiveCapacityMW,workloadMW:rival(state).currentWorkloadMW,regionalSupplyMW:market.availablePowerMW,committedMW:market.committedPowerMW,headroomMW:market.immediateFirmPowerHeadroomMW,playerMW:own(state).capacity.gridAllocationMW,playerCashCents:cash(state),bankCashCents:org(state,'northstar-commercial-bank').cashCents,supplierCashCents:org(state,'silicon-vein').cashCents,energyPrice:market.referenceEnergyPriceCentsPerMWh});
    }
    pairTrace[mode]=snapshots;
    const save=await createCampaignSave(state,{campaignId:'distress-'+seed+'-'+scenario+'-'+mode,simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
    if(!save.ok)problems.push({seed,mode,scenario,quarter:state.quarter,codes:[save.error.code]});
    else{
     const loaded=await loadCampaignSave(serializeCampaignSave(save.value),{isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true});
     if(!loaded.ok)problems.push({seed,mode,scenario,quarter:state.quarter,codes:[loaded.error.code]});else expect(loaded.value.state).toEqual(state);
    }
    rows.push({seed,mode,scenario,settled:trace.length,playerStatus:own(state).status,trace});
   }
  }
  const groups=scenarios.flatMap(scenario=>modes.map(mode=>{
   const group=rows.filter(r=>r.mode===mode&&r.scenario===scenario);
   return {scenario,mode,campaigns:group.length,quarters:group.reduce((n,r)=>n+r.settled,0),creditWitnesses:group.filter(r=>r.trace.some(t=>(t.settlement.creditDrawCents??0)>0)).length,restructurings:group.filter(r=>r.trace.some(t=>(t.settlement.restructuredPrincipalCents??0)>0)).length,soldLots:group.reduce((n,r)=>n+r.trace.filter(t=>t.settlement.soldOrderId).length,0),recovered:group.filter(r=>r.trace.some(t=>t.settlement.crisisOpening==='workout'&&t.phase==='normal')).length,endingWorkout:group.filter(r=>r.trace.at(-1)?.phase==='workout').length,closingDebtCents:group.map(r=>r.trace.at(-1)?.debtCents??0),closingCashCents:group.map(r=>r.trace.at(-1)?.cashCents??0),closingCapacityMW:group.map(r=>r.trace.at(-1)?.capacityMW??0),playerLiquidations:group.filter(r=>r.playerStatus==='liquidated').length};
  }));
  const report={rows,groups,problems,settledQuarters:rows.reduce((n,r)=>n+r.settled,0)};
  mkdirSync('audit-results',{recursive:true});writeFileSync('audit-results/f8c-rival-distress.json',JSON.stringify(report));
  console.log('F8C_RIVAL_DISTRESS',JSON.stringify({trajectories:rows.length,settledQuarters:report.settledQuarters,groups,problems:problems.slice(0,20)}));
  expect(problems).toEqual([]);expect(rows).toHaveLength(54);
  expect(rows.every(r=>r.settled===16||r.playerStatus==='liquidated')).toBe(true);
  expect(groups.some(g=>g.scenario==='temporary-distress'&&g.mode==='restructure'&&g.restructurings>0)).toBe(true);
  expect(groups.some(g=>g.scenario==='persistent-distress'&&g.mode==='disposal'&&g.soldLots>0)).toBe(true);
  expect(groups.filter(g=>g.mode==='credit').every(g=>g.restructurings===0&&g.soldLots===0)).toBe(true);
  expect(groups.filter(g=>g.mode==='restructure').every(g=>g.soldLots===0)).toBe(true);
 },180_000);
});


describe('F8C final integrated acceptance',()=>{
 it('compares 72 ordinary market campaigns across rival postures and public-data player policies',async()=>{
  const selected=(['scale','capital','technology'] as const).flatMap(posture=>Array.from({length:100},(_,i)=>i+1).filter(seed=>rivalPosture({seed,rivalStrategyVersion:1})===posture).slice(0,6));
  const modes=['legacy-rival','autonomous-rival'] as const;
  const playerPolicies=['disciplined-growth','resilience'] as const;
  type Trace={quarter:number;player:ReturnType<typeof financeSnapshot>;rivalCashCents:number;rivalDebtCents:number;rivalCapacityMW:number;rivalWorkloadMW:number;regionalHeadroomMW:number;unservedMW:number;newsCount:number;creditDrawCents:number;restructuredPrincipalCents:number;sold:boolean;phase:ReturnType<typeof rivalCrisisPhase>};
  type Row={seed:number;posture:RivalPosture;mode:typeof modes[number];policy:typeof playerPolicies[number];settled:number;terminal:string;roundTrips:number;research:number;forecasts:number;trace:Trace[]};
  const rows:Row[]=[],problems:Array<{seed:number;mode:string;policy:string;quarter:number;codes:string[]}>= [];
  for(const seed of selected)for(const policy of playerPolicies)for(const mode of modes){
   const session=CampaignSession.start({seed,ambition:policy==='resilience'?'resilience':'scale',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,exclusiveTierVersion:1,assetLedgerVersion:1,gridExpansionVersion:1,...(mode==='autonomous-rival'?{earlyRivalVersion:1 as const,rivalStrategyVersion:1 as const,rivalPowerVersion:1 as const,rivalCrisisVersion:1 as const,rivalCreditVersion:1 as const,rivalRestructureVersion:1 as const,rivalDisposalVersion:1 as const}:{})});
   const trace:Trace[]=[];
   let terminal='horizon',roundTrips=0,research=0,forecasts=0;
   const flag=(quarter:number,codes:string[])=>problems.push({seed,mode,policy,quarter,codes});
   for(let i=0;i<40;i++){
    let state=session.state;
    if(own(state).status==='liquidated'){terminal='liquidated';break;}
    const auction=state.economicIntegration?.auction;
    if(auction&&auction.closedQuarter===undefined&&auction.openedQuarter===state.quarter){
     const bid=session.executeIntegrationAuction(state.quarter,policy==='disciplined-growth'?'medium':'pass');
     if(bid.ok)state=session.state;
    }
    if(policy==='disciplined-growth'&&!gridExpansionReason(state)&&cash(state)>GRID_EXPANSION_COST_CENTS*2&&own(state).capacity.gridAllocationMW<=Math.min(own(state).capacity.installedITMW,own(state).capacity.operationalLimitMW,own(state).capacity.commissionedEquipmentMW+pendingEquipmentMW(state))){
     const result=session.executeEnergy(state.quarter,'expand-grid');
     if(result.ok)state=session.state;
    }
    if(state.quarter%4===0&&cash(state)>100_000_000){
     if(state.marketIntelligence&&session.executeIntelligence(state.quarter,'research').ok){research++;state=session.state;}
     if(state.strategicIntelligence&&session.executeStrategicIntel(state.quarter,'forecast').ok){forecasts++;state=session.state;}
    }
    const commands=policy==='disciplined-growth'?disciplinedPlan(state):financialPlan(state,'resilience','combined');
    const result=session.advance(commands);
    if(!result.ok){flag(state.quarter,result.issues.map(e=>e.code));terminal='invalid';break;}
    state=result.state;
    const rival=state.actors.find(a=>a.organizationId==='kestrel-compute')!.hiddenMetrics,firm=state.organizations.find(o=>o.id==='kestrel-compute')!,market=state.regionalMarkets[0]!,customer=state.actors.find(a=>a.organizationId==='asterion-ai')!.hiddenMetrics;
    const issues=validateGameState(state);
    if(issues.length)flag(state.quarter,issues.map(e=>e.code));
    const history=state.rivalEconomy?.history??[],row=history.at(-1);
    const news=projectNews(state),publicSignals=rivalPublicSignals(state),evidence=intelligenceEvidence(state);
    if(new Set(news.map(n=>n.id)).size!==news.length||news.some(n=>n.evidenceQuarter>n.publishedQuarter||n.publishedQuarter>state.quarter)||[...publicSignals,...evidence].some(e=>e.quarter>state.quarter||Object.keys(e).length!==2))flag(state.quarter,['audit.public_evidence']);
    if(mode==='autonomous-rival'){
     const draws=history.reduce((n,x)=>n+(x.creditDrawCents??0),0),paid=history.reduce((n,x)=>n+(x.bankPrincipalPaidCents??0),0);
     const expectedSales=history.filter(x=>x.soldOrderId&&x.quarter>=state.quarter-31).length;
     if(firm.debtCents!==draws-paid||news.filter(n=>n.templateId==='rival.equipment-sale').length!==expectedSales||news.filter(n=>n.templateId==='rival.power-release').length!==expectedSales)flag(state.quarter,['audit.rival_balance']);
     const served=(customer.nodeworksFlexibleMW??0)+(customer.kestrelFlexibleMW??0)+(customer.otherFlexibleMW??0);
     if(Math.abs(served+(customer.unservedFlexibleMW??0)-(customer.flexibleDemandMW??0))>1e-6||(customer.kestrelFlexibleMW??0)>(rival.effectiveCapacityMW??0)+1e-6)flag(state.quarter,['audit.flexible_capacity']);
    }
    trace.push({quarter:state.quarter,player:financeSnapshot(state),rivalCashCents:firm.cashCents,rivalDebtCents:firm.debtCents,rivalCapacityMW:rival.effectiveCapacityMW??0,rivalWorkloadMW:rival.currentWorkloadMW??0,regionalHeadroomMW:market.immediateFirmPowerHeadroomMW,unservedMW:customer.unservedFlexibleMW??Math.max(0,(customer.flexibleDemandMW??0)-(customer.nodeworksFlexibleMW??0)-(customer.kestrelFlexibleMW??0)-(customer.otherFlexibleMW??0)),newsCount:news.length,creditDrawCents:row?.creditDrawCents??0,restructuredPrincipalCents:row?.restructuredPrincipalCents??0,sold:!!row?.soldOrderId,phase:rivalCrisisPhase(state)});
    if(i===7||i===23||i===39||own(state).status==='liquidated'){
     const save=await createCampaignSave(state,{campaignId:'final-'+seed+'-'+mode+'-'+policy,simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
     if(!save.ok)flag(state.quarter,[save.error.code]);
     else{
      const loaded=await loadCampaignSave(serializeCampaignSave(save.value),{isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true});
      if(!loaded.ok)flag(state.quarter,[loaded.error.code]);
      else{expect(loaded.value.state).toEqual(state);expect(projectNews(loaded.value.state)).toEqual(news);roundTrips++;}
     }
    }
   }
   if(own(session.state).status==='liquidated')terminal='liquidated';
   rows.push({seed,posture:rivalPosture({seed,rivalStrategyVersion:1})!,mode,policy,settled:trace.length,terminal,roundTrips,research,forecasts,trace});
  }
  const groups=modes.flatMap(mode=>playerPolicies.map(policy=>{
   const group=rows.filter(r=>r.mode===mode&&r.policy===policy);
   return {mode,policy,campaigns:group.length,quarters:group.reduce((n,r)=>n+r.settled,0),liquidations:group.filter(r=>r.terminal==='liquidated').length,roundTrips:group.reduce((n,r)=>n+r.roundTrips,0),research:group.reduce((n,r)=>n+r.research,0),forecasts:group.reduce((n,r)=>n+r.forecasts,0),draws:group.filter(r=>r.trace.some(t=>t.creditDrawCents>0)).length,restructurings:group.filter(r=>r.trace.some(t=>t.restructuredPrincipalCents>0)).length,sales:group.reduce((n,r)=>n+r.trace.filter(t=>t.sold).length,0),closingPlayerCashCents:group.map(r=>(r.trace.at(-1)?.player.holdingCashCents??0)+(r.trace.at(-1)?.player.operatingCashCents??0)),closingPlayerCapacityMW:group.map(r=>r.trace.at(-1)?.player.effectiveMW??0),closingRivalCashCents:group.map(r=>r.trace.at(-1)?.rivalCashCents??0),closingRivalCapacityMW:group.map(r=>r.trace.at(-1)?.rivalCapacityMW??0)};
  }));
  const report={rows,groups,problems,settledQuarters:rows.reduce((n,r)=>n+r.settled,0)};
  mkdirSync('audit-results',{recursive:true});writeFileSync('audit-results/f8c-final-acceptance.json',JSON.stringify(report));
  console.log('F8C_FINAL_ACCEPTANCE',JSON.stringify({trajectories:rows.length,settledQuarters:report.settledQuarters,groups,problems:problems.slice(0,30)}));
  expect(problems).toEqual([]);expect(rows).toHaveLength(72);
  expect(rows.every(r=>r.settled===40||r.terminal==='liquidated')).toBe(true);
  expect(rows.every(r=>r.roundTrips>0)).toBe(true);
  expect(groups.filter(g=>g.mode==='autonomous-rival').every(g=>g.research>0&&g.forecasts>0)).toBe(true);
 },180_000);
});


describe('F8D final reputation acceptance',()=>{
 it('compares matched ordinary campaigns with and without contextual reputation',async()=>{
  const rows:Array<{seed:number;enabled:boolean;policy:string;settled:number;terminal:string;roundTrips:number;repairs:number;deferrals:number;promisesKept:number;promisesBroken:number;auctionsWon:number;pressureQuarters:number;negotiations:number;closing:ReturnType<typeof financeSnapshot>}>=[];
  const problems:Array<{seed:number;enabled:boolean;quarter:number;codes:string[]}>= [];
  for(const seed of seeds)for(const policy of ['growth','resilience'] as const)for(const enabled of [false,true]){
   const session=CampaignSession.start({seed,ambition:policy==='growth'?'scale':'resilience',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,exclusiveTierVersion:1,assetLedgerVersion:1,gridExpansionVersion:1,earlyRivalVersion:1,rivalStrategyVersion:1,rivalPowerVersion:1,rivalCrisisVersion:1,rivalCreditVersion:1,rivalRestructureVersion:1,rivalDisposalVersion:1,...(enabled?{reputationMemoryVersion:1 as const}:{})});
   let settled=0,terminal='horizon',roundTrips=0,repairs=0,deferrals=0,auctionsWon=0,pressureQuarters=0,negotiations=0;
   for(let i=0;i<32;i++){
    let state=session.state;
    if(own(state).status==='liquidated'){terminal='liquidated';break;}
    const auction=state.economicIntegration?.auction;
    if(auction&&auction.closedQuarter===undefined&&auction.openedQuarter===state.quarter){
     const result=session.executeIntegrationAuction(state.quarter,policy==='growth'?'high':'pass');
     if(result.ok){state=session.state;if(state.economicIntegration?.auction?.winner==='nodeworks')auctionsWon++;}
    }
    if(state.strategicAlliance&&!state.strategicAlliance.agreement&&session.signAlliance(state.quarter).ok)state=session.state;
    if(maraCompetitionQuarter(state)!==undefined&&kestrelPolicy(state,state.actors.find(a=>a.organizationId==='kestrel-compute')!).commercial==='win-customers')pressureQuarters++;
    let commands=policy==='growth'?disciplinedPlan(state):financialPlan(state,'resilience','combined');
    const event=getDilemma(state);
    if(event?.family==='grid-inspection'){
     // Alternate actual responses deterministically; never force an unavailable choice.
     const choiceId=(repairs+deferrals)%2===0?'defer':'repair';
     const next={...commands,dilemmaResponse:{eventId:event.id,choiceId}};
     if(!validateCommands(state,next).length)commands=next;
    }
    if(event?.family==='exclusive-offer'||event?.family==='exclusive-counter'){
     const next={...commands,dilemmaResponse:{eventId:event.id,choiceId:'counter'}};
     if(!validateCommands(state,next).length){commands=next;negotiations++;}
    }
    const terms=inspectionContext(state);
    if(terms?.severe&&terms.penaltyBps<150)problems.push({seed,enabled,quarter:state.quarter,codes:['audit.severe_floor']});
    const result=session.advance(commands);
    if(!result.ok){problems.push({seed,enabled,quarter:state.quarter,codes:result.issues.map(x=>x.code)});terminal='invalid';break;}
    settled++;state=result.state;
    const outcome=result.report.dilemmaOutcome;
    if(outcome?.family==='grid-inspection'){if(outcome.choiceId==='repair')repairs++;else deferrals++;}
    const issues=validateGameState(state);
    if(issues.length)problems.push({seed,enabled,quarter:state.quarter,codes:issues.map(x=>x.code)});
    const dossiers=getPublicCharacters(state);
    if(!enabled&&dossiers.some(d=>d.dimensions)||dossiers.some(d=>d.dimensions?.some(x=>[...x.positive,...x.negative].some(e=>e.quarter>=state.quarter||e.quarter<state.quarter-12))))problems.push({seed,enabled,quarter:state.quarter,codes:['audit.reputation_evidence']});
    if(outcome?.exclusiveDecision?.rejectionPercent!==undefined){
     const round=outcome.family==='exclusive-offer'?1:2;
     if(counterRisk(state,round,outcome.quarter).rejectionPercent!==outcome.exclusiveDecision.rejectionPercent)problems.push({seed,enabled,quarter:state.quarter,codes:['audit.counter_replay']});
    }
    if(i===7||i===23||i===31||own(state).status==='liquidated'){
     const save=await createCampaignSave(state,{campaignId:'f8d-'+seed+'-'+policy+'-'+enabled,simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
     if(!save.ok)throw Error(save.error.message);
     const loaded=await loadCampaignSave(serializeCampaignSave(save.value),{isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true});
     if(!loaded.ok)throw Error(loaded.error.message);
     expect(loaded.value.state).toEqual(state);expect(getPublicCharacters(loaded.value.state)).toEqual(dossiers);roundTrips++;
    }
   }
   if(own(session.state).status==='liquidated')terminal='liquidated';
   const promises=session.state.strategicAlliance?.agreement?.observations??[];
   rows.push({seed,enabled,policy,settled,terminal,roundTrips,repairs,deferrals,promisesKept:promises.filter(x=>x.kept).length,promisesBroken:promises.filter(x=>!x.kept).length,auctionsWon,pressureQuarters,negotiations,closing:financeSnapshot(session.state)});
  }
  const groups=[false,true].flatMap(enabled=>['growth','resilience'].map(policy=>{
   const group=rows.filter(r=>r.enabled===enabled&&r.policy===policy);
   return {enabled,policy,campaigns:group.length,quarters:group.reduce((n,r)=>n+r.settled,0),liquidations:group.filter(r=>r.terminal==='liquidated').length,roundTrips:group.reduce((n,r)=>n+r.roundTrips,0),repairs:group.reduce((n,r)=>n+r.repairs,0),deferrals:group.reduce((n,r)=>n+r.deferrals,0),promisesKept:group.reduce((n,r)=>n+r.promisesKept,0),promisesBroken:group.reduce((n,r)=>n+r.promisesBroken,0),auctionsWon:group.reduce((n,r)=>n+r.auctionsWon,0),pressureQuarters:group.reduce((n,r)=>n+r.pressureQuarters,0),negotiations:group.reduce((n,r)=>n+r.negotiations,0),closingCashCents:group.map(r=>r.closing.holdingCashCents+r.closing.operatingCashCents),closingCapacityMW:group.map(r=>r.closing.effectiveMW)};
  }));
  const report={rows,groups,problems,settledQuarters:rows.reduce((n,r)=>n+r.settled,0)};
  mkdirSync('audit-results',{recursive:true});writeFileSync('audit-results/f8d-final-acceptance.json',JSON.stringify(report));
  console.log('F8D_FINAL_ACCEPTANCE',JSON.stringify({trajectories:rows.length,settledQuarters:report.settledQuarters,groups,problems:problems.slice(0,30)}));
  expect(problems).toEqual([]);expect(rows).toHaveLength(48);
  expect(rows.every(r=>r.settled===32||r.terminal==='liquidated')).toBe(true);
  expect(rows.every(r=>r.roundTrips>0)).toBe(true);
 },180_000);
});


describe('F8E final progression acceptance',()=>{
 it('compares matched opening paths and actual later opportunities across three policies',async()=>{
  type EntryTrace={quarter:number;entry:number;readiness:ReturnType<typeof acquisitionReadiness>;finance:ReturnType<typeof financeSnapshot>;headroom:number;acquisition?:number;equity?:number;publicOffer?:number;sovereign?:number};
  const rows:Array<{seed:number;policy:Policy;enabled:boolean;terminal:string;settled:number;roundTrips:number;trace:EntryTrace[];acquisitions:number;trades:number;publicOutcome:string;sovereignDecision:string;velaShares:number}>= [];
  const problems:Array<{seed:number;policy:Policy;enabled:boolean;quarter:number;code:string}>= [];
  const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
  for(const seed of seeds)for(const policy of policies)for(const enabled of [false,true]){
   const session=CampaignSession.start({seed,ambition:policy==='growth'?'scale':policy==='resilience'?'resilience':'bottleneck',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,exclusiveTierVersion:1,assetLedgerVersion:1,gridExpansionVersion:1,earlyRivalVersion:1,rivalStrategyVersion:1,rivalPowerVersion:1,rivalCrisisVersion:1,rivalCreditVersion:1,rivalRestructureVersion:1,rivalDisposalVersion:1,reputationMemoryVersion:1,...(enabled?{progressionVersion:1 as const}:{})});
   let terminal='horizon',roundTrips=0,settled=0;
   const trace:EntryTrace[]=[];
   const record=(s:GameState):EntryTrace=>({quarter:s.quarter,entry:acquisitionEntryQuarter(s),readiness:acquisitionReadiness(s),finance:financeSnapshot(s),headroom:s.regionalMarkets[0]!.immediateFirmPowerHeadroomMW,acquisition:s.acquisitionMarket?.introducedQuarter,equity:s.capitalMarket?.openedQuarter,publicOffer:s.stateProcurement?.openedQuarter,sovereign:s.sovereignCapital?.openedQuarter});
   const flag=(quarter:number,code:string)=>problems.push({seed,policy,enabled,quarter,code});
   for(let i=0;i<28;i++){
    let state=session.state;trace.push(record(state));
    if(own(state).status==='liquidated'){terminal='liquidated';break;}
    // Apply identical public-information policies in both arms. Never inject funds or capacity.
    const q=state.quarter,m=state.acquisitionMarket;
    const settle=(result:{ok:boolean},before:number)=>{if(result.ok){state=session.state;if(total(state)!==before)flag(q,'audit.transaction_cash');}};
    if(m&&m.history.length===0&&!state.capitalMarket&&!state.competitiveTender&&policy!=='cash'){
     settle(session.executeAcquisition(q,policy==='growth'?'friendly-control':'minority-block'),total(state));
    }
    const terms=tenderTerms(state);
    const term=terms.find(t=>t.available&&t.action===(policy==='cash'?'withdraw':policy==='growth'?'premium-bid':'base-bid'))??terms.find(t=>t.available&&t.action===(policy==='cash'?'withdraw':'accept-counter'))??terms.find(t=>t.action==='withdraw');
    if(term)settle(session.executeTender(q,term.action),total(state));
    if(state.capitalMarket&&q%4===0&&policy!=='cash')settle(session.executeMarket(q,'buy'),total(state));
    if(state.stateProcurement?.openedQuarter===q&&!state.stateProcurement.decision){
     const result=session.executeStateBid(q,policy==='cash'?'pass':'competitive');
     if(!result.ok)settle(session.executeStateBid(q,'pass'),total(state));else state=session.state;
    }
    if(state.sovereignCapital?.openedQuarter===q&&!state.sovereignCapital.decision){
     const before=total(state),result=session.executeSovereign(q,policy==='growth'?'minority':'decline');
     if(!result.ok)settle(session.executeSovereign(q,'decline'),before);else settle(result,before);
    }
    const commands=policy==='growth'?disciplinedPlan(state):financialPlan(state,policy,'combined');
    const result=session.advance(commands);
    if(!result.ok){for(const issue of result.issues)flag(q,issue.code);terminal='invalid';break;}
    settled++;state=result.state;
    for(const issue of validateGameState(state))flag(state.quarter,issue.code);
    const expected=acquisitionEntryQuarter(state),actual=state.acquisitionMarket?.introducedQuarter;
    if((actual!==undefined&&actual!==expected)||(state.quarter>=expected&&actual===undefined))flag(state.quarter,'audit.acquisition_entry');
    if(state.capitalMarket&&state.capitalMarket.openedQuarter<10||state.stateProcurement&&state.stateProcurement.openedQuarter<23||state.sovereignCapital&&state.sovereignCapital.openedQuarter<24)flag(state.quarter,'audit.institutional_lower_bound');
    if(i===3||i===7||i===23||i===27||own(state).status==='liquidated'){
     const save=await createCampaignSave(state,{campaignId:'f8e-'+seed+'-'+policy+'-'+enabled,simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
     if(!save.ok)throw Error(save.error.message);
     const loaded=await loadCampaignSave(serializeCampaignSave(save.value),{isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true});
     if(!loaded.ok)throw Error(loaded.error.message);
     expect(loaded.value.state).toEqual(state);expect(record(loaded.value.state)).toEqual(record(state));roundTrips++;
    }
   }
   const s=session.state;if(own(s).status==='liquidated')terminal='liquidated';
   trace.push(record(s));
   rows.push({seed,policy,enabled,terminal,settled,roundTrips,trace,acquisitions:s.acquisitionMarket?.history.length??0,trades:s.capitalMarket?.trades.filter(t=>t.marketTrade==='player').length??0,publicOutcome:s.stateProcurement?.decision?.outcome??'none',sovereignDecision:s.sovereignCapital?.decision?.action??'none',velaShares:s.ownership.find(o=>o.companyId===VELA_ID&&o.ownerId===s.holding.organizationId)?.shares??0});
  }
  for(const row of rows.filter(r=>r.enabled)){
   const control=rows.find(r=>!r.enabled&&r.seed===row.seed&&r.policy===row.policy)!;
   for(const t of row.trace.filter(t=>t.quarter<=5)){
    const matched=control.trace.find(x=>x.quarter===t.quarter);
    if(!matched||JSON.stringify(t.finance)!==JSON.stringify(matched.finance)||t.headroom!==matched.headroom)problems.push({seed:row.seed,policy:row.policy,enabled:true,quarter:t.quarter,code:'audit.pre_entry_equivalence'});
   }
  }
  const groups=[false,true].flatMap(enabled=>policies.map(policy=>{
   const g=rows.filter(r=>r.enabled===enabled&&r.policy===policy),end=g.map(r=>r.trace.at(-1)!);
   return {enabled,policy,campaigns:g.length,quarters:g.reduce((n,r)=>n+r.settled,0),roundTrips:g.reduce((n,r)=>n+r.roundTrips,0),liquidations:g.filter(r=>r.terminal==='liquidated').length,early:end.filter(t=>t.acquisition===5).length,fallback:end.filter(t=>t.acquisition===6).length,growthWitnesses:end.filter(t=>t.readiness.growth).length,healthyWitnesses:end.filter(t=>t.readiness.healthy===3).length,equityOpened:end.filter(t=>t.equity!==undefined).length,publicOpened:end.filter(t=>t.publicOffer!==undefined).length,sovereignOpened:end.filter(t=>t.sovereign!==undefined).length,acquisitions:g.reduce((n,r)=>n+r.acquisitions,0),trades:g.reduce((n,r)=>n+r.trades,0),awards:g.filter(r=>r.publicOutcome==='awarded').length,subscriptions:g.filter(r=>['minority','strategic'].includes(r.sovereignDecision)).length,velaShares:g.map(r=>r.velaShares),closingCashCents:end.map(t=>t.finance.holdingCashCents+t.finance.operatingCashCents),closingCapacityMW:end.map(t=>t.finance.effectiveMW)};
  }));
  const report={rows,groups,problems,settledQuarters:rows.reduce((n,r)=>n+r.settled,0)};
  mkdirSync('audit-results',{recursive:true});writeFileSync('audit-results/f8e-final-acceptance.json',JSON.stringify(report));
  console.log('F8E_FINAL_ACCEPTANCE',JSON.stringify({trajectories:rows.length,settledQuarters:report.settledQuarters,groups,problems:problems.slice(0,30)}));
  expect(problems).toEqual([]);expect(rows).toHaveLength(72);
  expect(rows.every(r=>r.settled===28||r.terminal==='liquidated')).toBe(true);
  expect(rows.every(r=>r.roundTrips>0)).toBe(true);
  expect(groups.filter(g=>g.enabled).some(g=>g.early>0)).toBe(true);
 },180_000);
});


describe('F8F final corporate governance acceptance',()=>{
 it('compares actual shareholder actions and two-quarter promises in matched campaigns',async()=>{
  type Row={seed:number;policy:Policy;enabled:boolean;settled:number;terminal:string;roundTrips:number;adopted:number;fulfilled:number;missed:number;active:number;pressureQuarters:number;maxGrievances:number;reliefQuarters:number;growthBlocked:number;equityBlocked:number;dividends:number;issues:number;secondary:number;closing:ReturnType<typeof financeSnapshot>;votingShare:number};
  const rows:Row[]=[],problems:Array<{seed:number;policy:Policy;enabled:boolean;quarter:number;code:string}>=[];
  const total=(s:GameState)=>s.organizations.reduce((n,o)=>n+o.cashCents,0);
  for(const seed of seeds)for(const policy of policies)for(const enabled of [false,true]){
   const session=CampaignSession.start({seed,ambition:policy==='growth'?'scale':policy==='resilience'?'resilience':'bottleneck',eventRulesVersion:1,outageBalanceVersion:1,decisionBalanceVersion:1,exclusiveTierVersion:1,assetLedgerVersion:1,gridExpansionVersion:1,earlyRivalVersion:1,rivalStrategyVersion:1,rivalPowerVersion:1,rivalCrisisVersion:1,rivalCreditVersion:1,rivalRestructureVersion:1,rivalDisposalVersion:1,reputationMemoryVersion:1,progressionVersion:1,...(enabled?{assemblyVersion:1 as const}:{})});
   let settled=0,terminal='horizon',roundTrips=0,pressureQuarters=0,maxGrievances=0,reliefQuarters=0,growthBlocked=0,equityBlocked=0,dividends=0,issues=0,secondary=0,priorPressure=0;
   const flag=(quarter:number,code:string)=>problems.push({seed,policy,enabled,quarter,code});
   for(let i=0;i<24;i++){
    let state=session.state;const q=state.quarter;
    if(own(state).status==='liquidated'){terminal='liquidated';break;}
    const p=mandatePressure(state);
    if(p.length)pressureQuarters++;
    if(priorPressure&&!p.length)reliefQuarters++;
    priorPressure=p.length;maxGrievances=Math.max(maxGrievances,p.length);
    // Isolate the influence of confidence, retaining actual ownership, cash and calendar.
    const neutral=structuredClone(state);delete neutral.mandateHistory;
    if(boardApproved(boardBallot(neutral,'growth'))&&!boardApproved(boardBallot(state,'growth')))growthBlocked++;
    if(q%2===0&&executeCorporateAction(neutral,q,'subscribe-equity').ok&&!executeCorporateAction(state,q,'subscribe-equity').ok)equityBlocked++;
    if(JSON.stringify(boardBallot(state,'technical'))!==JSON.stringify(boardBallot(neutral,'technical'))||JSON.stringify(boardBallot(state,'retention'))!==JSON.stringify(boardBallot(neutral,'retention')))flag(q,'audit.protected_board_votes');
    if(p.some(g=>q<g.quarter+2||q>=g.expiresQuarter||!state.ownership.some(o=>o.ownerId===g.ownerId&&o.companyId==='nodeworks'&&o.votingShares>0)))flag(q,'audit.pressure_window');
    if(!enabled&&p.length)flag(q,'audit.legacy_pressure');
    let commands=policy==='growth'?disciplinedPlan(state):financialPlan(state,policy,'combined');
    // Public-information agendas: growth follows feasible funded expansion,
    // resilience seeks distributions when affordable, cash policy stresses
    // a broken growth promise followed by stability negotiations.
    if(enabled&&q%2===0&&hasVotingControl(state)&&(own(state).status??'operating')==='operating'){
     const mandate:Mandate=p.length?'stability':policy==='cash'&&q%6===2?'growth':policy==='resilience'&&executeCorporateAction(state,q,'distribute-dividend').ok?'distribution':policy==='growth'&&commands.launchInitiatives?.some(id=>['capacity-expansion-phase-i','secure-equipment-allocation','negotiate-firm-power'].includes(id))?'growth':'stability';
     const before=total(state),ownership=JSON.stringify(state.ownership);
     const r=session.executeMandate(q,mandate);
     if(r.ok){state=session.state;if(total(state)!==before||JSON.stringify(state.ownership)!==ownership)flag(q,'audit.mandate_created_assets');}
     else flag(q,'audit.mandate_refused:'+r.issues.map(x=>x.code).join(','));
    }
    // Actual secondary sales can reduce control, but never bypass existing
    // reserves or option commitments. Apply the same policy in both arms.
    let action:CorporateAction|undefined;
    if(policy==='cash'&&[1,3,5,7].includes(q))action='sell-fund';
    else if(q%4===2&&policy==='growth')action='subscribe-equity';
    else if(q%2===0&&policy==='resilience')action='distribute-dividend';
    if(action){
     const before=total(state),result=session.executeCorporate(q,action);
     if(result.ok){state=session.state;if(total(state)!==before)flag(q,'audit.transaction_cash');if(!hasVotingControl(state))flag(q,'audit.control_loss');
      if(action==='distribute-dividend')dividends++;else if(action==='subscribe-equity')issues++;else secondary++;
     }
    }
    // Recompute against the actual post-transaction budget and board ballot.
    commands=policy==='growth'?disciplinedPlan(state):financialPlan(state,policy,'combined');
    const r=session.advance(commands);
    if(!r.ok){for(const issue of r.issues)flag(q,issue.code);terminal='invalid';break;}
    state=r.state;settled++;
    for(const issue of validateGameState(state))flag(state.quarter,issue.code);
    if(enabled&&(state.corporateHistory??[]).some(r=>['subscribe-equity','distribute-dividend'].includes(r.action)&&r.quarter%2!==0))flag(state.quarter,'audit.assembly_cadence');
    if(i===3||i===11||i===23||own(state).status==='liquidated'){
     const save=await createCampaignSave(state,{campaignId:'f8f-'+seed+'-'+policy+'-'+enabled,simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
     if(!save.ok)throw Error(save.error.message);
     const loaded=await loadCampaignSave(serializeCampaignSave(save.value),{isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true});
     if(!loaded.ok)throw Error(loaded.error.message);
     expect(loaded.value.state).toEqual(state);expect(mandatePressure(loaded.value.state)).toEqual(mandatePressure(state));expect(boardBallot(loaded.value.state,'growth')).toEqual(boardBallot(state,'growth'));roundTrips++;
    }
   }
   const s=session.state,h=s.mandateHistory??[],statuses=h.map(r=>mandateStatus(s,r));
   if(own(s).status==='liquidated')terminal='liquidated';
   rows.push({seed,policy,enabled,settled,terminal,roundTrips,adopted:h.length,fulfilled:statuses.filter(v=>v==='fulfilled').length,missed:statuses.filter(v=>v==='missed').length,active:statuses.filter(v=>v==='active').length,pressureQuarters,maxGrievances,reliefQuarters,growthBlocked,equityBlocked,dividends,issues,secondary,closing:financeSnapshot(s),votingShare:s.ownership.filter(o=>o.companyId==='nodeworks'&&o.ownerId===s.holding.organizationId).reduce((n,o)=>n+o.votingShares,0)/own(s).issuedShares});
  }
  const groups=[false,true].flatMap(enabled=>policies.map(policy=>{
   const g=rows.filter(r=>r.enabled===enabled&&r.policy===policy);
   const sum=(key:'settled'|'roundTrips'|'adopted'|'fulfilled'|'missed'|'active'|'pressureQuarters'|'reliefQuarters'|'growthBlocked'|'equityBlocked'|'dividends'|'issues'|'secondary')=>g.reduce((n,r)=>n+r[key],0);
   return {enabled,policy,campaigns:g.length,quarters:sum('settled'),roundTrips:sum('roundTrips'),liquidations:g.filter(r=>r.terminal==='liquidated').length,adopted:sum('adopted'),fulfilled:sum('fulfilled'),missed:sum('missed'),active:sum('active'),pressureQuarters:sum('pressureQuarters'),maxGrievances:Math.max(...g.map(r=>r.maxGrievances)),reliefQuarters:sum('reliefQuarters'),growthBlocked:sum('growthBlocked'),equityBlocked:sum('equityBlocked'),dividends:sum('dividends'),equityIssues:sum('issues'),secondary:sum('secondary'),closingCashCents:g.map(r=>r.closing.holdingCashCents+r.closing.operatingCashCents),closingCapacityMW:g.map(r=>r.closing.effectiveMW),votingShares:g.map(r=>r.votingShare)};
  }));
  const report={rows,groups,problems,settledQuarters:rows.reduce((n,r)=>n+r.settled,0)};
  mkdirSync('audit-results',{recursive:true});writeFileSync('audit-results/f8f-final-acceptance.json',JSON.stringify(report));
  console.log('F8F_FINAL_ACCEPTANCE',JSON.stringify({trajectories:rows.length,settledQuarters:report.settledQuarters,groups,problems:problems.slice(0,30)}));
  expect(problems).toEqual([]);expect(rows).toHaveLength(72);
  expect(rows.every(r=>r.settled===24||r.terminal==='liquidated')).toBe(true);
  expect(rows.every(r=>r.roundTrips>0)).toBe(true);
  expect(groups.filter(g=>g.enabled).some(g=>g.fulfilled>0)).toBe(true);
  expect(groups.filter(g=>g.enabled).some(g=>g.missed>0&&g.pressureQuarters>0&&g.reliefQuarters>0)).toBe(true);
 },180_000);
});


describe('F8G final narrative acceptance',()=>{
 it('preserves exact matched simulation results while projecting only observed evidence',async()=>{
  const rows:Array<{seed:number;policy:Policy;settled:number;roundTrips:number;forecastRows:number;forecastKinds:string[];storySteps:number;linkedSteps:number;storyFamilies:string[];bulletins:number;bulletinKinds:string[];research:number;paidForecasts:number;resolvedForecasts:number;matchedForecasts:number;liquidated:boolean}>=[];
  const same=(a:unknown,b:unknown)=>expect(a).toEqual(b);
  const neutral=(s:GameState)=>{const n=structuredClone(s);delete n.narrativeVersion;return n;};
  for(const seed of seeds)for(const policy of policies){
   const options={seed,ambition:policy==='growth'?'scale' as const:policy==='resilience'?'resilience' as const:'bottleneck' as const,eventRulesVersion:1 as const,outageBalanceVersion:1 as const,decisionBalanceVersion:1 as const,exclusiveTierVersion:1 as const,assetLedgerVersion:1 as const,gridExpansionVersion:1 as const,earlyRivalVersion:1 as const,rivalStrategyVersion:1 as const,rivalPowerVersion:1 as const,rivalCrisisVersion:1 as const,rivalCreditVersion:1 as const,rivalRestructureVersion:1 as const,rivalDisposalVersion:1 as const,reputationMemoryVersion:1 as const,progressionVersion:1 as const,assemblyVersion:1 as const};
   const control=CampaignSession.start(options),enabled=CampaignSession.start({...options,narrativeVersion:1});
   let settled=0,roundTrips=0,forecastRows=0,research=0,paidForecasts=0;
   const forecasts=new Set<string>(),families=new Set<string>(),storySteps=new Set<string>(),linked=new Set<string>(),bulletins=new Map<string,string>();
   for(let i=0;i<32;i++){
    let s=enabled.state;const q=s.quarter;
    same(neutral(s),control.state);
    if(own(s).status==='liquidated')break;
    // Identical paid actions in both arms. No private information used to choose them.
    if(q>=20&&q%2===0&&s.marketIntelligence){
     const a=control.executeIntelligence(q,'research'),b=enabled.executeIntelligence(q,'research');same(a.ok,b.ok);
     if(b.ok)research++;s=enabled.state;
    }
    if(q>=26&&q%2===0&&s.strategicIntelligence){
     const a=control.executeStrategicIntel(q,'forecast'),b=enabled.executeStrategicIntel(q,'forecast');same(a.ok,b.ok);
     if(b.ok)paidForecasts++;s=enabled.state;
    }
    same(neutral(s),control.state);
    const watch=worldForecasts(s),stories=storyThreads(s),news=projectNews(s),intel=narrativeIntelligence(s);
    const baseNews=projectNews(control.state);
    same(news.filter(n=>!n.id.startsWith('bulletin:')),baseNews);
    expect(worldForecasts(control.state)).toEqual([]);expect(storyThreads(control.state)).toEqual([]);expect(narrativeIntelligence(control.state)).toBeUndefined();
    expect(new Set(news.map(n=>n.id)).size).toBe(news.length);
    expect(news.every(n=>n.evidenceQuarter<=n.publishedQuarter&&n.publishedQuarter<=q)).toBe(true);
    const changed=structuredClone(s);changed.seed=seed+999999;for(const a of changed.actors)a.hiddenMetrics={unseen:999};
    same(worldForecasts(changed),watch);same(storyThreads(changed),stories);same(projectNews(changed),news);same(narrativeIntelligence(changed),intel);
    for(const f of watch){
     forecasts.add(f.kind);forecastRows++;
     expect(f.evidenceQuarter<=q&&f.fromQuarter>=q&&f.toQuarter<=q+2).toBe(true);
     if(f.kind==='grid-watch')expect(f.riskPercent).toBeUndefined();
    }
    for(const t of stories){
     families.add(t.events[0]!.family);
     for(const e of t.events){
      storySteps.add(e.eventId);expect(e.quarter).toBeLessThan(q);
      expect(s.dilemmaHistory).toContainEqual(e);
      if(e.parentEventId){linked.add(e.eventId);expect(t.events.some(p=>p.eventId===e.parentEventId&&p.quarter<e.quarter)).toBe(true);}
     }
     for(const o of t.observations)expect(s.campaignIdentity?.quarters.some(r=>r.eventId===o.eventId&&r.quarter===o.quarter&&r.deliveredMW===o.deliveredMW&&r.serviceCreditCents===o.serviceCreditCents)).toBe(true);
    }
    const evidence=intelligenceEvidence(s);
    for(const n of news.filter(n=>n.id.startsWith('bulletin:'))){
     bulletins.set(n.id,n.templateId);
     expect(n.publishedQuarter).toBeGreaterThan(q-32);
     // The original public signal function has a three-quarter view when
     // queried at its own evidence quarter.
     expect(intelligenceEvidence(s,n.evidenceQuarter).some(e=>e.quarter===n.evidenceQuarter&&rivalPublicationId(e)===n.id)).toBe(true);
    }
    if(intel){
     expect(new Set(intel.evidence.map(e=>e.publicationId)).size).toBe(intel.evidence.length);
     expect(intel.evidence.every(e=>news.some(n=>n.id===e.publicationId))).toBe(true);
     if(intel.forecast?.quarter===q)same(intel.forecast.evidence,evidence);
    }
    if(i===0||i===11||i===23||i===31){
     for(const [arm,state] of [['control',control.state],['enabled',s]] as const){
      const save=await createCampaignSave(state,{campaignId:'f8g-'+seed+'-'+policy+'-'+arm,simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z'});
      if(!save.ok)throw Error(save.error.message);
      const loaded=await loadCampaignSave(serializeCampaignSave(save.value),{isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true});
      if(!loaded.ok)throw Error(loaded.error.message);
      same(loaded.value.state,state);same(worldForecasts(loaded.value.state),worldForecasts(state));same(storyThreads(loaded.value.state),storyThreads(state));same(projectNews(loaded.value.state),projectNews(state));same(narrativeIntelligence(loaded.value.state),narrativeIntelligence(state));roundTrips++;
     }
    }
    const commands=policy==='growth'?disciplinedPlan(s):financialPlan(s,policy,'combined');
    const a=control.advance(commands),b=enabled.advance(commands);
    if(!a.ok||!b.ok)throw Error(JSON.stringify({seed,policy,q,a:a.ok?'ok':a.issues,b:b.ok?'ok':b.issues}));
    same(neutral(b.state),a.state);same(b.report,a.report);same(validateGameState(b.state),[]);settled++;
   }
   const end=enabled.state,records=end.strategicIntelligence?.forecasts??[];
   rows.push({seed,policy,settled,roundTrips,forecastRows,forecastKinds:[...forecasts],storySteps:storySteps.size,linkedSteps:linked.size,storyFamilies:[...families],bulletins:bulletins.size,bulletinKinds:[...new Set(bulletins.values())],research,paidForecasts,resolvedForecasts:records.filter(r=>r.resolution).length,matchedForecasts:records.filter(r=>r.resolution?.matched).length,liquidated:own(end).status==='liquidated'});
  }
  const sum=(key:'settled'|'roundTrips'|'forecastRows'|'storySteps'|'linkedSteps'|'bulletins'|'research'|'paidForecasts'|'resolvedForecasts'|'matchedForecasts')=>rows.reduce((n,r)=>n+r[key],0);
  const summary={campaigns:rows.length*2,settledQuarters:sum('settled')*2,roundTrips:sum('roundTrips'),forecastRows:sum('forecastRows'),forecastKinds:[...new Set(rows.flatMap(r=>r.forecastKinds))],storySteps:sum('storySteps'),linkedSteps:sum('linkedSteps'),storyFamilies:[...new Set(rows.flatMap(r=>r.storyFamilies))],bulletins:sum('bulletins'),bulletinKinds:[...new Set(rows.flatMap(r=>r.bulletinKinds))],research:sum('research'),paidForecasts:sum('paidForecasts'),resolvedForecasts:sum('resolvedForecasts'),matchedForecasts:sum('matchedForecasts'),liquidations:rows.filter(r=>r.liquidated).length*2};
  mkdirSync('audit-results',{recursive:true});writeFileSync('audit-results/f8g-final-acceptance.json',JSON.stringify({summary,rows}));
  console.log('F8G_FINAL_ACCEPTANCE',JSON.stringify(summary));
  expect(rows).toHaveLength(36);expect(rows.every(r=>r.settled===32||r.liquidated)).toBe(true);
  expect(summary.forecastRows).toBeGreaterThan(0);expect(summary.linkedSteps).toBeGreaterThan(0);expect(summary.bulletins).toBeGreaterThan(0);
  expect(summary.paidForecasts).toBeGreaterThan(0);expect(summary.resolvedForecasts).toBeGreaterThan(0);
 },240_000);
});
