import { canContinueGroup, canManageCompany } from '../systems/corporateGroup';
import { CampaignIdentityPanel, AmbitionSelector } from './CampaignIdentityPanel';
import type { Ambition } from '../campaign/identity';
import { getInitiativeDefinition } from '../scenario/initiatives';
import { gameText, useGameLocale } from '../../i18n/game';
import { useI18n } from '../../i18n';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Activity, ArrowUpRight, Banknote, Building2, Check, FolderOpen,
  ChevronRight, CircleAlert, Cpu, Gauge, Globe2, Landmark,
  Radar, RadioTower, ListChecks, ShieldCheck, Sparkles,
} from 'lucide-react';
import { CampaignSession, GUIDED_CAMPAIGN_QUARTERS } from '../campaign/session';
import { COMPUTE_BOTTLENECK_INITIATIVES, type StrategicInitiativeDefinition } from '../scenario/initiatives';
import type { GameState, TurnaroundActionId, ValidationIssue } from '../domain/types';
import type { CreditorWorkoutProposal } from '../systems/creditorWorkout';
import type { AdministrationTrigger } from '../systems/administration';
import type { QuarterReport } from '../systems/quarterReport';
import { formatMillions, formatMoney, formatPercent, formatQuarter } from './format';
import { IndexedDbCampaignSaveRepository } from '../persistence/indexedDbRepository';
import type { CampaignSaveSummary } from '../persistence/repository';
import { exportCampaignSave, importCampaignSave } from '../persistence/transfer';
import { CAMPAIGN_SIMULATION_VERSION, isCampaignSimulationCompatible } from '../campaign/session';
import { COMPUTE_BOTTLENECK_SCENARIO_ID, COMPUTE_BOTTLENECK_SCENARIO_VERSION } from '../scenario/computeBottleneck';
import { CampaignStoragePanel } from './CampaignStoragePanel';
import type { ContractRenewalDraft } from './ContractPortfolioPanel';
import { RegionalCommandMap } from './RegionalCommandMap';
import { CommandCenterBriefing } from './CommandCenterBriefing';
import { CorporationOverview } from './CorporationOverview';
import { MarketsOverview } from './MarketsOverview';
import { QuarterStrategyOverview } from './QuarterStrategyOverview';
import { WorldEventsPanel } from './WorldEventsPanel';
import { ProcurementMarketPanel } from './ProcurementMarketPanel';
import { getProcurementQuotes, PROCUREMENT_LEADERSHIP } from '../systems/procurementMarket';
import { EXPEDITE_COST_CENTS, EXPEDITE_LEADERSHIP, pendingSupplyEvents } from '../systems/worldEvents';

import { EventChronicle, QuantaProjectsPanel, ExclusiveAgreementPanel } from './DilemmaPanel';
import { dilemmaDescription } from '../systems/dilemmas';
import { QuarterPulsePanel } from './QuarterPulsePanel';
import { pulseBudget, pulseCommands } from '../campaign/quarterPulse';
import { ExecutivePlanReview, type ExecutiveView, type PlanEntry } from './ExecutivePlanReview';
import { getRenewalOpportunities } from '../systems/renewalOpportunities';
import { getExecutiveCrises } from '../systems/executiveCrises';
import { getTurnaroundAction } from '../scenario/turnaround';

const money = (cents: number) => formatMillions(cents);
const campaignRepository = new IndexedDbCampaignSaveRepository();
const loadCompatibility = {
  isSimulationCompatible: isCampaignSimulationCompatible,
  isScenarioCompatible: (scenarioId: string, scenarioVersion: string) =>
    scenarioId === COMPUTE_BOTTLENECK_SCENARIO_ID && scenarioVersion === COMPUTE_BOTTLENECK_SCENARIO_VERSION,
};
function getCash(state: GameState, id: string): number {
  return state.organizations.find((item) => item.id === id)?.cashCents ?? 0;
}
function getDebt(state: GameState, id: string): number {
  return state.debts.filter((item) => item.borrowerId === id)
    .reduce((sum, item) => sum + item.principalCents, 0);
}
function activeProjectIds(state: GameState): Set<string> {
  return new Set(state.projects.filter((item) => item.remainingQuarters > 0).map((item) => item.initiativeId));
}
function StatCard({ label, value, note, icon: Icon, tone = 'neutral' }: {
  label: string; value: string; note: string; icon: typeof Banknote; tone?: 'neutral' | 'good' | 'warn';
}) {
  return <div className="pop-stat">
    <div className="pop-stat-top"><span>{label}</span><Icon size={16} /></div>
    <strong className={tone === 'good' ? 'tone-good' : tone === 'warn' ? 'tone-warn' : ''}>{value}</strong>
    <small>{note}</small>
  </div>;
}

function SectionTitle({ eyebrow, title, right }: { eyebrow: string; title: string; right?: ReactNode }) {
  return <div className="pop-section-title">
    <div><span className="pop-eyebrow">{eyebrow}</span><h2>{title}</h2></div>
    {right}
  </div>;
}

function OpeningScreen({ onStart, onOpenArchive }: { onStart: (ambition: Ambition) => void; onOpenArchive: () => void }) {
  const [ambition, setAmbition] = useState<Ambition>('scale');
  return <main className="pop-opening"><button type="button" className="pop-opening-archive" style={{ position: "absolute", top: 20, right: 20 }} aria-label={gameText("Change language")} onClick={() => useI18n.getState().setLocale(useI18n.getState().locale === "ru" ? "en" : "ru")}>{useI18n.getState().locale === "ru" ? "EN" : "RU"}</button>
    <div className="pop-opening-mark"><Building2 size={28} /></div>
    <span className="pop-eyebrow">{gameText("POPOLY · STRATEGIC SIMULATION")}</span>
    <h1>{gameText("The Compute")}<br /><em>{gameText("Bottleneck")}</em></h1>
    <p>{gameText("Lead Meridian Group through eight decisive quarters. Control the dependencies that shape the future of regional compute infrastructure.")}</p>
    <div className="pop-opening-facts">
      <span><Landmark size={16} /> {gameText("Meridian Group")}</span><span><Cpu size={16} /> {gameText("NodeWorks")}</span><span><Globe2 size={16} /> {gameText('North Region · 2035')}</span>
    </div>
    <AmbitionSelector value={ambition} onChange={setAmbition}/>
    <button data-testid="start-campaign" className="pop-primary pop-start" onClick={() => onStart(ambition)}>{gameText("Establish command")} <ChevronRight size={17} /></button>
    <button className="pop-opening-archive" onClick={onOpenArchive}><FolderOpen size={15} /> {gameText("Resume a saved campaign")}</button>
    <small className="pop-muted">{gameText("New campaign · Seed 2035 · Eight-quarter opening")}</small>
  </main>;
}

function QuarterReportPanel({ report, state, onOpenCorporation }: { report: QuarterReport; state: GameState; onOpenCorporation: (target: string) => void }) {
  const holdingBridge = report.entityCashBridges.find((item) => item.organizationId === 'meridian-group');
  const company = report.companies.find((item) => item.companyId === 'nodeworks');
  const companyBridge = company?.cashBridge;
  const principalRepaid = (report.debtRepayments ?? [])
    .filter((item) => item.borrowerId === 'nodeworks')
    .reduce((sum, item) => sum + item.principalCents, 0);
  const actions = report.actorActions ?? [];
  const launched = report.projectsLaunched ?? [];
  const completed = report.projectsCompleted ?? [];
  const initiativeName = (id: string) =>
    COMPUTE_BOTTLENECK_INITIATIVES.find((item) => item.id === id)?.name ?? id.replaceAll('-', ' ');
  return <section className="pop-panel pop-report">
    <SectionTitle eyebrow={gameText("RESOLUTION")} title={`${formatQuarter(report.quarter)} · ${gameText("Quarter review")}`} right={<span className="pop-pill pop-pill-green">{gameText("Resolved")}</span>} />
    <div className="pop-report-grid">
      <div><small>{gameText("NodeWorks revenue")}</small><strong>{money(company?.operations.revenueCents ?? 0)}</strong></div>
      <div><small>{gameText("Operating contribution")}</small><strong className={(company?.operations.operatingCashContributionCents ?? 0) >= 0 ? 'tone-good' : 'tone-warn'}>{money(company?.operations.operatingCashContributionCents ?? 0)}</strong></div>
      <div><small>{gameText("Energy expense")}</small><strong>{money(company?.operations.energyCostCents ?? 0)}</strong></div>
      <div><small>{gameText("NodeWorks closing cash")}</small><strong>{money(companyBridge?.closingCashCents ?? getCash(state, 'nodeworks'))}</strong></div>
      <div><small>{gameText("Meridian closing cash")}</small><strong>{money(holdingBridge?.closingCashCents ?? getCash(state, 'meridian-group'))}</strong></div>
      <div><small>{gameText("NodeWorks interest paid")}</small><strong>{money(companyBridge?.interestPaidCents ?? 0)}</strong></div>
      <div><small>{gameText("NodeWorks principal repaid")}</small><strong>{money(principalRepaid)}</strong></div>
    </div>
    {launched.length > 0 && <div className="pop-report-line"><Check size={15} /> Initiatives launched: {launched.map(initiativeName).join(', ')}</div>}
    {completed.length > 0 && <div className="pop-report-line"><Sparkles size={15} /> Projects completed: {completed.map(initiativeName).join(', ')}</div>}
    {(report.projectCashCommitmentCents ?? 0) > 0 && <div className="pop-report-line"><Banknote size={15} /> Project capital committed: {money(report.projectCashCommitmentCents ?? 0)}</div>}
    {report.executiveOutcomes?.map((row) => <div className="pop-report-line" key={row.action + ':' + row.quarter}><strong>{gameText(row.action==='option-vested'?'Options vested':'CTO departed after offer expiry')}</strong> · {formatQuarter(row.quarter)} · {gameText('Reliability change')} {(row.reliabilityDelta*100).toFixed(2)} pp · {row.shares.toLocaleString('en-GB')} {gameText('shares')}</div>)}
    {report.activistPurchase && <div className="pop-report-line" data-testid="activist-arrival"><strong>{gameText('Halden purchased shares')}</strong> · {report.activistPurchase.shares.toLocaleString()} {gameText('shares')} · {money(report.activistPurchase.costCents)} · {gameText('Next planning boundary')} {formatQuarter(report.activistPurchase.quarter)}</div>}
    {report.dilemmaOutcome && <div className="pop-report-line"><strong>{gameText(dilemmaDescription(report.dilemmaOutcome).title)}</strong> · {gameText(dilemmaDescription(report.dilemmaOutcome).label)} · {money(report.dilemmaOutcome.costCents)}{report.dilemmaOutcome.exclusiveDecision && <> · {gameText('Negotiation result: ' + report.dilemmaOutcome.exclusiveDecision.outcome)} · {money(report.dilemmaOutcome.exclusiveDecision.priceCents)} / MW-quarter</>}</div>}
    {report.projectRiskOutcomes?.map((outcome) => <div className="pop-report-line" key={outcome.projectId}>{gameText(getInitiativeDefinition(outcome.projectId.replace(/-q\d+$/, ''))?.name ?? outcome.projectId)} · {gameText('Project risk: ' + outcome.status)}</div>)}
    {report.quantaOutcomes?.map((outcome) => <div className="pop-report-line" key={outcome.projectId}>Quanta Forge · {gameText('Quanta status: ' + outcome.status)} · {outcome.deliveredMW} MW-eq · {formatQuarter(outcome.deliveryQuarter)}</div>)}
    {report.resourceQuote&&<div className="pop-report-line"><strong>{gameText('Equipment quote price index')}</strong> · {(report.resourceQuote.unitPriceIndexBps/100).toFixed(1)}% · {gameText('Supplier stock reduction')} {report.resourceQuote.stockReductionMW} MW-eq</div>}
    {report.factoryExpansion&&<div className="pop-report-line"><strong>{gameText('Factory expansion completed')}</strong> · Silicon Vein · {formatQuarter(report.factoryExpansion.completedQuarter??report.factoryExpansion.dueQuarter)}</div>}
    {report.procurementOutcomes?.map((outcome) => <div className="pop-report-line" key={outcome.orderId}>{gameText(outcome.kind === 'ordered' ? "Alternative equipment ordered" : "Alternative equipment commissioned")} · {outcome.quantityMWEquivalent} MW-eq · {formatQuarter(outcome.deliveryQuarter)} · {money(outcome.costCents)}</div>)}
    {report.supplyEventOutcomes?.map((outcome) => <div className="pop-report-line" key={outcome.orderId}>{gameText(outcome.response === 'expedited' ? "Alternative freight secured" : "Shipment delayed")} · {formatQuarter(outcome.arrivalQuarter)} · {money(outcome.costCents)}</div>)}
    {!!report.contractRenewals?.length && <div className="pop-contract-list">
      <span className="pop-eyebrow">{gameText("NEGOTIATION OUTCOMES")}</span>
      {report.contractRenewals.map((item) => {
        const contract = state.operatingCompanies.find((company) => company.organizationId === item.providerId)?.contracts.find((entry) => entry.id === item.contractId);
        const canRetry = item.status !== 'accepted' && contract?.termEndQuarter !== undefined && contract.termEndQuarter >= state.quarter && contract.termEndQuarter - state.quarter <= (contract.renewalNoticeQuarters ?? 0);
        return <article className="pop-contract" key={item.contractId}>
          <div className="pop-contract-heading"><div><strong>{state.organizations.find((entry) => entry.id === item.customerId)?.name ?? item.customerId}</strong><small>{item.contractId}</small></div><span className={item.status === 'accepted' ? 'pop-pill pop-pill-green' : 'pop-pill pop-pill-warn'}>{gameText(item.status)}</span></div>
          <div className="pop-contract-metrics"><span><small>{gameText("Offered price · USD / MW-quarter")}</small><strong>{money(item.offeredPriceCents)}</strong></span><span><small>{gameText("Guaranteed workload · MW")}</small><strong>{item.offeredWorkloadMW.toFixed(1)}</strong></span>{item.counterPriceCents !== undefined && <span><small>{gameText("Customer counterprice")}</small><strong>{money(item.counterPriceCents)}</strong></span>}{item.termQuarters !== undefined && <span><small>{gameText("New term")}</small><strong>{item.termQuarters} {gameText("quarters")}</strong></span>}</div>
          <p>{gameText(item.message)}</p>
          {canRetry ? <><p className="pop-muted">{gameText(contract?.renewalCounteroffer ? "A binding counteroffer is available this quarter. Accept it or propose different terms." : "You may submit another proposal while the renewal window remains open. A new decision is not guaranteed to be accepted.")}</p><button type="button" className="pop-primary" onClick={() => onOpenCorporation(`contract-${item.contractId}`)}>{gameText("Review renewal terms")} <ArrowUpRight size={14} /></button></> : item.status !== 'accepted' ? <p className="pop-muted">{gameText("The previous renewal window is no longer open.")}</p> : null}
        </article>;
      })}
    </div>}
    {report.contractNegotiations?.map((item) => <div className="pop-report-line" key={item.contractId}><Activity size={15} /> Contract offer {item.contractId}: {gameText(item.status)} — {gameText(item.message)}</div>)}
    {report.companies.filter(c=>c.operations.technologyEnergySavingsCents!==undefined).map(c=><div className="pop-report-line" key={'tech-'+c.companyId}><strong>{gameText('Technology energy savings')}</strong> · {c.companyId} · {formatMoney(c.operations.technologyEnergySavingsCents??0)}</div>)}
    {report.economicShock&&<div className="pop-report-line"><strong>{gameText('Energy and technology shock')}</strong> · {formatQuarter(report.economicShock.activatedQuarter)}</div>}
    {report.integratedAuctionOutcome&&<div className="pop-report-line"><strong>{gameText('Sealed firm-power auction')} · 2 MW</strong> · {gameText(report.integratedAuctionOutcome.winner==='kestrel'?'Kestrel won power rights':'Power auction closed without sale')} · {formatMoney(report.integratedAuctionOutcome.paidCents??0)}</div>}
    {report.powerAuctionOutcome&&<div className="pop-report-line"><strong>{gameText('Sealed firm-power auction')}</strong> · {gameText(report.powerAuctionOutcome.winner==='boreal'?'Boreal won power rights':'Power auction closed without sale')} · {formatMoney(report.powerAuctionOutcome.paidCents??0)}</div>}
    {report.companies.filter(c=>c.operations.fixedEnergySettlement).map(c=><div className="pop-report-line" key={'energy-'+c.companyId}><strong>{gameText('Fixed-price energy supply')}</strong> · {gameText('Savings versus spot')}: {formatMoney(c.operations.fixedEnergySettlement!.savingCents)}</div>)}
    {report.bankingPolicies?.map(p=><div className="pop-report-line" key={p.lenderId}><Banknote size={15}/>{state.organizations.find(o=>o.id===p.lenderId)?.name??p.lenderId} · {gameText('Base quarterly lending rate')} {(p.baseQuarterlyInterestRate*100).toFixed(2)}% · {gameText('Minimum borrower score')} {p.minimumCreditScore}</div>)}
    {report.creditDecisions?.map((item, index) => <div className="pop-report-line" key={`${item.lenderId}-${index}`}><Banknote size={15} /> Credit decision: {gameText(item.status)} — {gameText(item.reason)}</div>)}
    {report.debtArrears?.map((item) => <div className="pop-report-line" key={item.debtId}><CircleAlert size={15} /> Debt arrears {item.debtId}: {money(item.totalArrearsCents)} · {item.status}</div>)}
    {report.covenantUpdates?.map((item) => <div className="pop-report-line" key={item.debtId}><ShieldCheck size={15} /> Covenant {item.debtId}: {gameText(item.status)} · DSCR {item.debtServiceCoverage.toFixed(2)}×{item.reasons.length ? ` · ${gameText(item.reasons.join('; '))}` : ''}</div>)}
    {report.debtRestructurings?.map((item, index) => <div className="pop-report-line" key={`${item.debtId}-restructure-${index}`}><Banknote size={15} /> Restructuring {item.debtId}: {gameText(item.status)} — {gameText(item.reason)}</div>)}
    {report.debtRefinancings?.map((item) => <div className="pop-report-line" key={item.oldDebtId}><Banknote size={15} /> Refinanced {item.oldDebtId}: {money(item.refinancedPrincipalCents)} · fee {money(item.feeCents)}</div>)}
    {actions.length > 0 ? <div className="pop-event-list"><span className="pop-eyebrow">{gameText("WORLD ACTIVITY")}</span>{actions.map((action, index) =>
      <div className="pop-event" key={`${action.actorId}-${index}`}><span>{action.actorId.replaceAll('-', ' ')}</span><p>{gameText(action.summary)}</p></div>)}</div>
      : <p className="pop-muted pop-report-empty">{gameText("No major external events were recorded this quarter.")}</p>}
  </section>;
}

export default function CampaignApp() {
  const locale = useGameLocale();
  const setLocale = useI18n((store) => store.setLocale);
  const [session, setSession] = useState<CampaignSession | null>(null);
  const [activeView, setActiveView] = useState<ExecutiveView>('command');
  const [reviewMode, setReviewMode] = useState<'plan' | 'outcome'>('plan');
  const [navigationTarget, setNavigationTarget] = useState<string | null>(null);
  useEffect(() => {
    if (!navigationTarget) return;
    const target = document.getElementById(navigationTarget) ?? document.getElementById('campaign-view-title');
    if (target) {
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    setNavigationTarget(null);
  }, [activeView, navigationTarget]);
  const navigate = (view: ExecutiveView, target = 'campaign-view-title') => {
    if (session?.quarterPulse && view !== 'review') return;
    setActiveView(view);
    if (view === 'review') setReviewMode('plan');
    setNavigationTarget(target);
  };
  const [selected, setSelected] = useState<string[]>([]);
  const [selectedProcurement, setSelectedProcurement] = useState<string | null>(null);
  const [selectedExpediteOrders, setSelectedExpediteOrders] = useState<string[]>([]);
  const [selectedTurnaroundActions, setSelectedTurnaroundActions] = useState<TurnaroundActionId[]>([]);
  const [renewalDrafts, setRenewalDrafts] = useState<Record<string, ContractRenewalDraft>>({});
  const [selectedLoanOffers, setSelectedLoanOffers] = useState<string[]>([]);
  const [creditRequest, setCreditRequest] = useState({
    borrowerId: 'nodeworks', amountDollars: '', termQuarters: '4', collateral: '',
  });
  const [report, setReport] = useState<QuarterReport | null>(null);
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [revision, setRevision] = useState(0);
  const [showStorage, setShowStorage] = useState(false);
  const [campaigns, setCampaigns] = useState<CampaignSaveSummary[]>([]);
  const [storageBusy, setStorageBusy] = useState(false);
  const [storageMessage, setStorageMessage] = useState<string | null>(null);

  const startCampaign = (ambition: Ambition) => {
    const next = CampaignSession.start({ seed: 2035, ambition, repository: campaignRepository });
    setSession(next);
    setActiveView('command');
    setReviewMode('plan');
    setNavigationTarget('campaign-view-title');
    setSelected([]);
    setSelectedExpediteOrders([]);
    setSelectedProcurement(null);
    setSelectedTurnaroundActions([]);
    setRenewalDrafts({});
    setSelectedLoanOffers([]);
    setCreditRequest({ borrowerId: 'nodeworks', amountDollars: '', termQuarters: '4', collateral: '' });
    setReport(null);
    setIssues([]);
    setStorageMessage(null);
    setShowStorage(false);
    setRevision((value) => value + 1);
  };

  const refreshCampaigns = async (showBusy = true) => {
    if (showBusy) setStorageBusy(true);
    try {
      const result = await campaignRepository.list();
      if (result.ok) setCampaigns(result.value);
      else setStorageMessage(result.error.message);
    } catch (error) {
      setStorageMessage(error instanceof Error ? error.message : 'Could not refresh the campaign archive.');
    } finally {
      if (showBusy) setStorageBusy(false);
    }
  };

  const openArchive = () => {
    setShowStorage(true);
    setStorageMessage(null);
    void refreshCampaigns();
  };

  const saveCurrentCampaign = async () => {
    if (!session) return;
    setStorageBusy(true);
    try {
      const result = await session.save();
      if (!result.ok) setStorageMessage(result.error.message);
      else {
        setStorageMessage('Campaign snapshot saved locally.');
        await refreshCampaigns(false);
      }
    } catch (error) {
      setStorageMessage(error instanceof Error ? error.message : 'Could not save the current campaign.');
    } finally {
      setStorageBusy(false);
    }
  };

  const loadCampaign = async (campaignId: string) => {
    setStorageBusy(true);
    try {
      const result = await CampaignSession.restore(campaignId, campaignRepository);
      if (!result.ok) setStorageMessage(result.error.message);
      else {
        setSession(result.value.session);
        setActiveView('command');
        setReviewMode('plan');
        setNavigationTarget('campaign-view-title');
        setSelected([]);
        setSelectedExpediteOrders([]);
        setSelectedProcurement(null);
        setSelectedTurnaroundActions([]);
        setRenewalDrafts({});
        setSelectedLoanOffers([]);
        setCreditRequest({ borrowerId: 'nodeworks', amountDollars: '', termQuarters: '4', collateral: '' });
        setReport(null);
        setIssues([]);
        setStorageMessage(result.value.recoveredFromPrevious
          ? 'The current revision was unavailable. Restored the previous valid snapshot.'
          : 'Campaign loaded and validated successfully.');
        setShowStorage(false);
        setRevision((value) => value + 1);
      }
    } catch (error) {
      setStorageMessage(error instanceof Error ? error.message : 'Could not load the selected campaign.');
    } finally {
      setStorageBusy(false);
    }
  };

  const exportCampaign = async (campaignId: string) => {
    setStorageBusy(true);
    let objectUrl: string | null = null;
    try {
      const result = await exportCampaignSave(campaignRepository, campaignId, loadCompatibility);
      if (!result.ok) setStorageMessage(result.error.message);
      else {
        const blob = new Blob([result.value], { type: 'application/json' });
        objectUrl = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = `popoly-${campaignId}.json`;
        anchor.click();
        setStorageMessage('Validated campaign JSON exported.');
      }
    } catch (error) {
      setStorageMessage(error instanceof Error ? error.message : 'Could not export the selected campaign.');
    } finally {
      if (objectUrl) window.setTimeout(() => URL.revokeObjectURL(objectUrl!), 1_000);
      setStorageBusy(false);
    }
  };

  const importCampaign = async (file: File | null) => {
    if (!file) return;
    setStorageBusy(true);
    try {
      const serialized = await file.text();
      const imported = await importCampaignSave(campaignRepository, serialized, loadCompatibility);
      if (!imported.ok) {
        setStorageMessage(imported.error.message);
        return;
      }

      const restored = await CampaignSession.restore(imported.value.save.campaignId, campaignRepository);
      if (!restored.ok) {
        setStorageMessage(restored.error.message);
      } else {
        setSession(restored.value.session);
        setActiveView('command');
        setReviewMode('plan');
        setNavigationTarget('campaign-view-title');
        setSelected([]);
        setSelectedExpediteOrders([]);
        setSelectedProcurement(null);
        setSelectedTurnaroundActions([]);
        setRenewalDrafts({});
        setSelectedLoanOffers([]);
        setCreditRequest({ borrowerId: 'nodeworks', amountDollars: '', termQuarters: '4', collateral: '' });
        setReport(null);
        setIssues([]);
        setShowStorage(false);
        setStorageMessage('Campaign imported, validated, and opened.');
        setRevision((value) => value + 1);
      }
      await refreshCampaigns(false);
    } catch (error) {
      setStorageMessage(error instanceof Error ? error.message : 'Could not import the selected campaign file.');
    } finally {
      setStorageBusy(false);
    }
  };

  const storagePanel = <CampaignStoragePanel campaigns={campaigns} activeCampaignId={session?.campaignId ?? ''}
    busy={storageBusy} onLoad={(id) => void loadCampaign(id)} onExport={(id) => void exportCampaign(id)}
    onImport={(file) => void importCampaign(file)} onRefresh={() => void refreshCampaigns()} />;

  if (!session) return <div className="pop-opening-shell" lang={locale}><OpeningScreen onStart={startCampaign} onOpenArchive={openArchive} />
    {showStorage && <div className="pop-opening-storage">{storagePanel}</div>}
  </div>;

  const state = session.state;
  const currentReport = session.currentReport;
  const pulse = session.quarterPulse;
  const lockedBudget = pulse ? pulseBudget(state, pulse) : null;
  const holdingCash = getCash(state, 'meridian-group');
  const nodeworksCash = getCash(state, 'nodeworks');
  const holdingDebt = getDebt(state, 'meridian-group');
  const nodeworksDebt = getDebt(state, 'nodeworks');
  const company = state.operatingCompanies.find((item) => item.organizationId === 'nodeworks');
  const market = state.regionalMarkets[0];
  const operating = currentReport.companies.find((item) => item.companyId === 'nodeworks')?.operations;
  const active = activeProjectIds(state);
  const selectedDefinitions = COMPUTE_BOTTLENECK_INITIATIVES.filter((item) => selected.includes(item.id));
  const selectedQuote = getProcurementQuotes(state).find((quote) => quote.id === selectedProcurement);
  const procurementCost = selectedQuote?.costCents ?? 0;
  const procurementLeadership = selectedQuote ? PROCUREMENT_LEADERSHIP : 0;
  const leadershipSelected = procurementLeadership + selectedDefinitions.reduce((sum, item) => sum + item.leadershipCost, 0) + selectedExpediteOrders.length * EXPEDITE_LEADERSHIP;
  const cashSelected = procurementCost + selectedDefinitions.reduce((sum, item) => sum + item.upfrontCostCents, 0) + selectedExpediteOrders.length * EXPEDITE_COST_CENTS;
  const leadershipAvailable = state.holding.leadershipCapacityPerQuarter;
  const remainingLeadership = Math.max(0, leadershipAvailable - leadershipSelected - selectedTurnaroundActions.length);
  const remainingCash = Math.max(0, holdingCash - cashSelected);
  const toggle = (initiative: StrategicInitiativeDefinition) => {
    setIssues([]);
    setSelected((current) => current.includes(initiative.id)
      ? current.filter((id) => id !== initiative.id)
      : [...current, initiative.id]);
  };
  const restartCampaign = () => {
    if (window.confirm('Start a new campaign? Unsaved progress in the current session will be lost.')) {
      setSession(null);
      setShowStorage(false);
    }
  };
  const renewalCommands = (company?.contracts ?? []).flatMap((contract) => {
    if (!(currentReport.contractsInRenewalWindow ?? []).includes(contract.id)) return [];
    const draft = renewalDrafts[contract.id];
    if (!draft?.enabled) return [];
    return [{
      contractId: contract.id,
      offeredPriceCentsPerMWQuarter: Math.round(Number(draft.priceDollars) * 100),
      offeredWorkloadMW: Number(draft.workloadMW),
      termQuarters: Number(draft.termQuarters),
      ...(draft.acceptCounteroffer ? { acceptCounteroffer: true } : {}),
    }];
  });
  const requestedAmountCents = Math.round(Number(creditRequest.amountDollars) * 100);
  const creditRequests = creditRequest.amountDollars.trim() && Number.isFinite(requestedAmountCents) &&
    requestedAmountCents > 0 && Number.isInteger(Number(creditRequest.termQuarters))
    ? [{
      borrowerId: creditRequest.borrowerId,
      requestedPrincipalCents: requestedAmountCents,
      termQuarters: Number(creditRequest.termQuarters),
      ...(creditRequest.collateral.trim() ? { collateralDescription: creditRequest.collateral.trim() } : {}),
    }]
    : [];
  const fileNodeWorksAdministration = (requestedTrigger?: AdministrationTrigger) => {
    const hasDebtDefault = state.debts.some((debt) => debt.borrowerId === 'nodeworks' && debt.paymentStatus === 'defaulted');
    const hasOverdueTrade = (state.operatingPayables ?? []).some((payable) =>
      payable.entityId === 'nodeworks' && payable.outstandingAmountCents > 0 && payable.dueQuarter < state.quarter);
    const result = session.openAdministration('nodeworks', requestedTrigger ??
      (hasDebtDefault ? 'debt-default' : hasOverdueTrade ? 'trade-creditor-arrears' : 'voluntary'));
    if (!result.ok) {
      setIssues([{ code: result.code, message: result.message, entityId: 'nodeworks' }]);
      return;
    }
    setReport(null);
    setSelectedProcurement(null);
    setSelectedExpediteOrders([]);
    setSelected([]);
    setIssues([]);
    setRevision((value) => value + 1);
  };
  const completeNodeWorksReorganization = (caseId: string) => {
    const result = session.reorganizeAdministration(caseId);
    if (!result.ok) {
      setIssues([{ code: result.code, message: result.message, entityId: 'nodeworks' }]);
      return;
    }
    setReport(null);
    setIssues([]);
    setRevision((value) => value + 1);
  };

  const proposeNodeWorksWorkout = (proposal: CreditorWorkoutProposal) => {
    const result = session.proposeCreditorWorkout(proposal);
    if (!result.ok) {
      setIssues([{ code: result.code, message: result.message, entityId: proposal.entityId }]);
      return;
    }
    setReport(null);
    setIssues([]);
    setRevision((value) => value + 1);
  };

  const liquidateNodeWorks = (caseId: string) => {
    if (!window.confirm(gameText(canContinueGroup(state) ? 'Liquidate NodeWorks? This is irreversible. The remaining controlled company can continue operating.' : 'Liquidate NodeWorks? This is irreversible. All subsidiary assets will be realized, creditor claims distributed, and the campaign will end.'))) return;
    const result = session.liquidateAdministration(caseId);
    if (!result.ok) {
      setIssues([{ code: result.code, message: result.message, entityId: 'nodeworks' }]);
      return;
    }
    setReport(null);
    setSelected([]);
    setSelectedExpediteOrders([]);
    setSelectedProcurement(null);
    setSelectedTurnaroundActions([]);
    setIssues([]);
    setRevision((value) => value + 1);
  };

  const beginQuarter = () => {
    const result = session.beginQuarter({
      launchInitiatives: selected,
      expediteEquipmentOrderIds: selectedExpediteOrders,
      ...(selectedQuote ? { acceptProcurementQuoteId: selectedQuote.id } : {}),
      turnaroundActions: selectedTurnaroundActions.map((actionId) => ({ companyId: 'nodeworks', actionId })),
      contractRenewals: renewalCommands,
      acceptLoanOffers: selectedLoanOffers.map((offerId) => ({ offerId })),
      requestCredit: creditRequests,
    });
    if (!result.ok) {
      setIssues(result.issues);
      return;
    }
    setIssues([]);
    setActiveView('review');
    setReviewMode('plan');
    setNavigationTarget('campaign-view-title');
    setRevision((value) => value + 1);
  };
  const advanceMonth = () => {
    if (!pulse) return;
    const result = session.advanceMonth(pulse.quarter, pulse.month);
    if (!result.ok) { setIssues(result.issues); return; }
    setIssues([]);
    if (result.kind === 'month') {
      setRevision((value) => value + 1);
      return;
    }
    setReport(result.report);
    setReviewMode('outcome');
    setActiveView('review');
    setNavigationTarget('campaign-view-title');
    setSelected([]);
    setSelectedExpediteOrders([]);
    setSelectedProcurement(null);
    setSelectedTurnaroundActions([]);
    setRenewalDrafts({});
    setSelectedLoanOffers([]);
    setCreditRequest({ borrowerId: 'nodeworks', amountDollars: '', termQuarters: '4', collateral: '' });
    setIssues([]);
    setRevision((value) => value + 1);
  };

  const handleDilemma = (eventId: string, choiceId: string) => {
    if (!pulse) return;
    const result = session.chooseDilemma(pulse.quarter, eventId, choiceId);
    if (!result.ok) { setIssues(result.issues); return; }
    setIssues([]);
    setRevision((value) => value + 1);
  };
  const handleEmergency = (id: string) => {
    if (!pulse) return;
    const result = session.chooseEmergency(pulse.quarter, id);
    if (!result.ok) { setIssues(result.issues); return; }
    setIssues([]);
    setRevision((value) => value + 1);
  };
  const skipQuietMonths = () => {
    if (!pulse) return;
    const result = session.skipQuietMonths(pulse.quarter, pulse.month);
    if (!result.ok) { setIssues(result.issues); return; }
    setIssues([]);
    setRevision((value) => value + 1);
  };
  const planEntries: PlanEntry[] = [
    ...selectedDefinitions.map((item) => ({ id: item.id, label: item.name, detail: `${money(item.upfrontCostCents)} · ${item.leadershipCost} ${gameText('leadership')}`, view: 'strategy' as const })),
    ...selectedTurnaroundActions.map((id) => ({ id: 'recovery-' + id, label: getTurnaroundAction(id)?.name ?? id, detail: gameText('Financial recovery program'), view: 'corporation' as const, target: 'finance' })),
    ...renewalCommands.map((item) => ({ id: item.contractId, label: item.acceptCounteroffer ? 'Accept counteroffer' : 'Prepare renewal proposal', detail: `${item.contractId} · ${formatMoney(item.offeredPriceCentsPerMWQuarter)} / MW · ${item.offeredWorkloadMW} MW · ${item.termQuarters} ${gameText('quarters')}`, view: 'corporation' as const, target: 'contract-' + item.contractId })),
    ...selectedLoanOffers.map((id) => ({ id: 'loan-' + id, label: 'Accept loan offer', detail: id, view: 'corporation' as const, target: 'finance' })),
    ...creditRequests.map((item) => ({ id: 'credit-request', label: 'Request credit', detail: `${item.borrowerId} · ${formatMoney(item.requestedPrincipalCents)} · ${item.termQuarters} ${gameText('quarters')}`, view: 'corporation' as const, target: 'finance' })),
    ...selectedExpediteOrders.map((id) => ({ id: 'freight-' + id, label: 'Alternative freight', detail: `${id} · ${money(EXPEDITE_COST_CENTS)}`, view: 'events' as const, target: 'world-events' })),
    ...(selectedQuote ? [{ id: selectedQuote.id, label: selectedQuote.supplierName, detail: `${selectedQuote.quantityMWEquivalent} MW-eq · ${money(selectedQuote.costCents)} · ${formatQuarter(selectedQuote.deliveryQuarter)}`, view: 'events' as const, target: 'procurement-market' }] : []),
  ];
  const crises = getExecutiveCrises(state, currentReport);
  const renewalCount = getRenewalOpportunities(state).filter((item) => item.companyId === 'nodeworks').length;
  const shipmentCount = pendingSupplyEvents(state).length;
  const quoteCount = getProcurementQuotes(state).length;
  const eventCount = shipmentCount + quoteCount;
  const invalidCreditDraft = Boolean(creditRequest.amountDollars.trim() || creditRequest.collateral.trim()) &&
    (!Number.isSafeInteger(requestedAmountCents) || requestedAmountCents <= 0 || creditRequests.length !== 1 ||
      Number(creditRequest.termQuarters) < 2 || Number(creditRequest.termQuarters) > 12);
  const closed = company?.status === 'liquidated' && !canContinueGroup(state);
  const lockedCommands = pulse ? pulseCommands(pulse, state) : null;
  const lockedCount = lockedCommands ? (lockedCommands.launchInitiatives?.length ?? 0) + (lockedCommands.turnaroundActions?.length ?? 0) + (lockedCommands.contractRenewals?.length ?? 0) + (lockedCommands.acceptLoanOffers?.length ?? 0) + (lockedCommands.requestCredit?.length ?? 0) + (lockedCommands.expediteEquipmentOrderIds?.length ?? 0) + (lockedCommands.acceptProcurementQuoteId ? 1 : 0) + (pulse?.dilemmaResponse ? 1 : 0) : null;
  const visibleView = pulse ? 'review' : activeView;
  const nav: { id: ExecutiveView; title: string; short: string; icon: typeof Activity; count?: number }[] = [
    { id: 'command', title: 'Command center', short: 'Command', icon: Activity },
    { id: 'corporation', title: 'Corporation', short: 'Group', icon: Building2 },
    { id: 'markets', title: 'Markets & intel', short: 'Markets', icon: Globe2 },
    { id: 'events', title: 'World events', short: 'Events', icon: RadioTower, count: eventCount },
    { id: 'strategy', title: 'Quarter strategy', short: 'Strategy', icon: Radar },
    { id: 'review', title: 'Turn briefing', short: 'Turn', icon: ListChecks, count: lockedCount ?? planEntries.length },
  ];
  const navItems = (mobile = false) => nav.map(({ id, title, short, icon: Icon, count }) =>
    <button type="button" key={id} className={`${mobile ? 'pop-mobile-item' : 'pop-nav-item'} ${visibleView === id ? 'active' : ''}`} aria-current={visibleView === id ? 'page' : undefined} data-testid={`${mobile ? 'mobile-' : ''}nav-${id}`} disabled={Boolean(pulse && id !== 'review')} onClick={() => navigate(id)}><Icon size={17}/><span>{gameText(mobile ? short : title)}</span>{count !== undefined && count > 0 && <b className="pop-nav-count">{count}</b>}</button>);
  const openCorporation = (target: string) => navigate('corporation', target);
  const showOutcome = () => { setActiveView('review'); setReviewMode('outcome'); setNavigationTarget('campaign-view-title'); };

  return <div className="pop-app pop-experience" lang={locale} data-revision={revision} data-view={visibleView}>
    <aside className="pop-sidebar">
      <div className="pop-brand"><div className="pop-brand-mark">P</div><div><strong>POPOLY</strong><small>TECH DOMINION</small></div></div>
      <div className="pop-campaign-tag"><span className="pop-live-dot"/> {gameText(closed ? 'CAMPAIGN CONCLUDED' : 'LIVE CAMPAIGN')}</div>
      <nav className="pop-side-nav" aria-label={gameText("Game navigation")}><span className="pop-nav-label">{gameText("STRATEGIC OFFICE")}</span>{navItems()}</nav>
      <div className="pop-sidebar-bottom"><span>{gameText("THE COMPUTE BOTTLENECK")}</span><small>{gameText('Simulation version')} {CAMPAIGN_SIMULATION_VERSION}</small><button type="button" className="pop-quiet-button" onClick={restartCampaign}>{gameText("Restart campaign")}</button></div>
    </aside>
    <main className="pop-main">
      <header className="pop-topbar"><div><span className="pop-eyebrow">{gameText("MERIDIAN GROUP / EXECUTIVE OFFICE")}</span><h1 id="campaign-view-title" tabIndex={-1}>{gameText(nav.find((item) => item.id === visibleView)!.title)}</h1></div>
        <div className="pop-topbar-right"><span className="pop-quarter-chip" data-testid="current-quarter">{formatQuarter(state.quarter)}</span><button type="button" className="pop-quiet-button" onClick={() => setLocale(locale === 'ru' ? 'en' : 'ru')} aria-label={gameText("Change language")}>{locale === 'ru' ? 'EN' : 'RU'}</button><button type="button" className="pop-secondary-button" data-testid="campaign-save" onClick={() => void saveCurrentCampaign()} disabled={storageBusy}><Banknote size={14}/>{gameText("Save")}</button><button type="button" className="pop-quiet-button" data-testid="campaign-archive" aria-expanded={showStorage} onClick={() => showStorage ? setShowStorage(false) : openArchive()}><FolderOpen size={14}/>{gameText("Archive")}</button></div>
      </header>
      <nav className="pop-mobile-nav" aria-label={gameText("Game navigation")}>{navItems(true)}</nav>
      <div className="pop-turn-bar">
        <div className="pop-turn-stat"><small>{gameText('Holding cash')}</small><strong>{money(holdingCash)}</strong></div>
        <div className="pop-turn-stat"><small>{gameText('Investment committed')}</small><strong>{money(lockedBudget?.capital ?? cashSelected)}</strong></div>
        <div className="pop-turn-stat"><small>{gameText('Leadership used')}</small><strong>{lockedBudget?.leadership ?? (leadershipSelected + selectedTurnaroundActions.length)}/{leadershipAvailable}</strong></div>
        <div className="pop-turn-stat"><small>{gameText('Queued decisions')}</small><strong>{lockedCount ?? planEntries.length}</strong></div>
        <div className="pop-turn-actions">{report && !pulse && <button type="button" className="pop-quiet-button" onClick={showOutcome}>{gameText('Last quarter')}</button>}<button type="button" className="pop-primary" data-testid="review-turn" disabled={closed || Boolean(pulse)} onClick={() => navigate('review')}>{gameText(pulse ? 'Execution in progress' : 'Review decisions')} <ArrowUpRight size={16}/></button></div>
      </div>
      {storageMessage && <div role="status" className="pop-storage-message">{gameText(storageMessage)}<button onClick={() => setStorageMessage(null)}>{gameText("Dismiss")}</button></div>}
      {showStorage && storagePanel}
      {issues.length > 0 && visibleView !== 'review' && <div role="alert" className="pop-issues"><strong>{gameText('Engine validation')}</strong>{issues.map((item, index) => <p key={index}>{item.code} — {gameText(item.message)}</p>)}</div>}
      {pulse ? <QuarterPulsePanel state={state} pulse={pulse} issues={issues} onEmergency={handleEmergency} onDilemma={handleDilemma} onNext={advanceMonth} onSkip={skipQuietMonths}/> : activeView === 'corporation' ? <CorporationOverview
        state={state}
        report={currentReport}
        renewalDrafts={renewalDrafts}
        onRenewalDraftChange={(contractId, draft) => setRenewalDrafts((current) => ({ ...current, [contractId]: draft }))}
        selectedLoanOffers={selectedLoanOffers}
        onToggleLoanOffer={(offerId) => setSelectedLoanOffers((current) =>
          current.includes(offerId) ? current.filter((id) => id !== offerId) : [...current, offerId])}
        creditRequest={creditRequest}
        onCreditRequestChange={setCreditRequest}
        selectedTurnaroundActionIds={selectedTurnaroundActions}
        onToggleTurnaroundAction={(actionId) => setSelectedTurnaroundActions((current) =>
          current.includes(actionId) ? current.filter((id) => id !== actionId) : [...current, actionId])}
        onTender={(quarter,action)=>{
          const result=session.executeTender(quarter,action);
          if(!result.ok){setIssues(result.issues);return;}
          setIssues([]);setRevision(v=>v+1);
        }}
        onExecuteGroup={(quarter,companyId,action) => {
          const result=session.executeGroup(quarter,companyId,action);
          if(!result.ok){setIssues(result.issues);return;}
          setIssues([]);setRevision(value=>value+1);
        }}
        onExecuteAcquisition={(quarter, action) => {
          const result = session.executeAcquisition(quarter, action);
          if (!result.ok) { setIssues(result.issues); return; }
          setIssues([]);
          setRevision((value) => value + 1);
        }}
        onExecuteExecutive={(quarter, action) => {
          const result = session.executeExecutive(quarter, action);
          if (!result.ok) { setIssues(result.issues); return; }
          setIssues([]);
          setRevision((value) => value + 1);
        }}
        onExecuteCorporate={(quarter, action) => {
          const result = session.executeCorporate(quarter, action);
          if (!result.ok) { setIssues(result.issues); return; }
          setIssues([]);
          setRevision((value) => value + 1);
        }}
        onFileAdministration={fileNodeWorksAdministration}
        onReorganizeAdministration={completeNodeWorksReorganization}
        onLiquidateAdministration={liquidateNodeWorks}
        onProposeWorkout={proposeNodeWorksWorkout}
      /> : activeView === 'markets' ? <MarketsOverview state={state} report={currentReport} activityReport={report ?? undefined} onStrategicIntel={(quarter,action)=>{const result=session.executeStrategicIntel(quarter,action);if(!result.ok){setIssues(result.issues);return;}setIssues([]);setRevision(v=>v+1);}} onPolicy={(quarter,action)=>{const result=session.executePolicy(quarter,action);if(!result.ok){setIssues(result.issues);return;}setIssues([]);setRevision(v=>v+1);}} onSovereign={(quarter,action)=>{const result=session.executeSovereign(quarter,action);if(!result.ok){setIssues(result.issues);return;}setIssues([]);setRevision(v=>v+1);}} onStateBid={(quarter,bid)=>{const result=session.executeStateBid(quarter,bid);if(!result.ok){setIssues(result.issues);return;}setIssues([]);setRevision(v=>v+1);}} onRegulatory={(quarter,action)=>{const result=session.executeRegulatory(quarter,action);if(!result.ok){setIssues(result.issues);return;}setIssues([]);setRevision(v=>v+1);}} onIntelligence={(quarter,action)=>{const result=session.executeIntelligence(quarter,action);if(!result.ok){setIssues(result.issues);return;}setIssues([]);setRevision(v=>v+1);}} onSignAlliance={quarter=>{const result=session.signAlliance(quarter);if(!result.ok){setIssues(result.issues);return;}setIssues([]);setRevision(v=>v+1);}} onCyber={(quarter,action)=>{const result=session.executeCyber(quarter,action);if(!result.ok){setIssues(result.issues);return;}setIssues([]);setRevision(v=>v+1);}} onPress={(quarter,action)=>{const result=session.executePress(quarter,action);if(!result.ok){setIssues(result.issues);return;}setIssues([]);setRevision(v=>v+1);}} onIntegration={(quarter,action)=>{const result=session.executeIntegrationAuction(quarter,action);if(!result.ok){setIssues(result.issues);return;}setIssues([]);setRevision(v=>v+1);}} onInvestFactory={quarter=>{const result=session.investFactory(quarter);if(!result.ok){setIssues(result.issues);return;}setIssues([]);setRevision(v=>v+1);}} onResearch={(quarter,action)=>{const result=session.executeResearch(quarter,action);if(!result.ok){setIssues(result.issues);return;}setIssues([]);setRevision(v=>v+1);}} onEnergy={(quarter,action)=>{const result=session.executeEnergy(quarter,action);if(!result.ok){setIssues(result.issues);return;}setIssues([]);setRevision(v=>v+1);}} onTrade={(quarter,action)=>{const result=session.executeMarket(quarter,action);if(!result.ok){setIssues(result.issues);return;}setIssues([]);setRevision(v=>v+1);}}/> :
        activeView === 'events' ? <section className="pop-event-workspace">
          <div className="pop-experience-heading"><span className="pop-eyebrow">{gameText('WORLD SIGNALS')}</span><h2>{gameText('Events and opportunities')}</h2><p>{gameText('The world keeps moving. Respond to interruptions, secure limited offers and track delivery commitments.')}</p></div>
          {eventCount === 0 && <div className="pop-panel pop-event-empty"><RadioTower size={24}/><strong>{gameText('No time-limited world decisions')}</strong><p>{gameText('New supplier offers and logistics incidents appear as the campaign develops.')}</p></div>}
          <ProcurementMarketPanel state={state} selected={selectedProcurement} availableCash={holdingCash - cashSelected} availableLeadership={leadershipAvailable - leadershipSelected - selectedTurnaroundActions.length} onSelect={setSelectedProcurement} />
      <ExclusiveAgreementPanel state={state}/>
      <QuantaProjectsPanel state={state}/>
      <EventChronicle state={state}/>
      <CampaignIdentityPanel state={state}/>
      <WorldEventsPanel state={state} selected={selectedExpediteOrders} remainingCash={remainingCash} remainingLeadership={remainingLeadership} onToggle={(id) => setSelectedExpediteOrders((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])} />
      
        </section> : activeView === 'strategy' ? <>{closed ? <div className="pop-panel"><h2>{gameText('Campaign concluded')}</h2><button type="button" className="pop-primary" onClick={restartCampaign}>{gameText('Start a new campaign')}</button></div> : state.groupManagementEnabled && !canManageCompany(state,'nodeworks') ? <section className="pop-panel pop-identity"><h3>{gameText('NodeWorks management unavailable')}</h3><button type="button" className="pop-secondary-button" onClick={()=>openCorporation('corporate-group')}>{gameText('GROUP PORTFOLIO')}</button></section> : <QuarterStrategyOverview state={state} selected={selected} active={active} issues={issues} turnaroundCount={selectedTurnaroundActions.length} expediteCount={selectedExpediteOrders.length} procurementCost={procurementCost} procurementLeadership={procurementLeadership} onToggle={toggle} onResolve={() => navigate('review')} />}</> :
        activeView === 'review' ? <>
          <div className="pop-review-tabs"><button type="button" aria-pressed={reviewMode === 'plan'} onClick={() => setReviewMode('plan')}>{gameText('Current plan')}</button><button type="button" aria-pressed={reviewMode === 'outcome'} disabled={!report} onClick={() => setReviewMode('outcome')}>{gameText('Last quarter')}</button></div>
          {reviewMode === 'outcome' && report ? <><div className="pop-experience-heading"><span className="pop-eyebrow">{gameText('TURN RESOLVED')}</span><h2>{gameText('The world has moved')}</h2><p>{formatQuarter(report.quarter)} → {formatQuarter(state.quarter)}</p></div><QuarterReportPanel report={report} state={state} onOpenCorporation={openCorporation}/>{report.quarter === 8 && <CampaignIdentityPanel state={state} compact/>}<div className="pop-experience-confirm"><button type="button" className="pop-primary" onClick={() => navigate('command')}>{gameText('Continue to command')} <ArrowUpRight size={16}/></button></div></> :
          <ExecutivePlanReview quarter={state.quarter} entries={planEntries} cash={holdingCash} capital={cashSelected} leadership={leadershipSelected + selectedTurnaroundActions.length} leadershipLimit={leadershipAvailable} issues={issues} pendingEvents={eventCount + renewalCount} invalidCreditDraft={invalidCreditDraft} closed={closed} onNavigate={navigate} onCommit={beginQuarter}/>}
        </> : <>
          <section className="pop-hero pop-command-hero">
        <div className="pop-hero-copy"><span className="pop-eyebrow"><i className="pop-eyebrow-pulse" /> {gameText('STRATEGIC POSITION')} · {gameText('North Region')} · {formatQuarter(state.quarter)}</span><h2>Meridian Group <em>{gameText("Strategic command")}</em></h2>
          <p>{gameText("Monitor the world, make decisions and advance the quarter when ready.")}</p>
          <div className="pop-hero-meta"><span><b className="pop-live-dot" /> {gameText(closed ? 'CAMPAIGN CONCLUDED' : 'LIVE CAMPAIGN')}</span><span>{gameText("MERIDIAN GROUP")}</span><span>{gameText("THE COMPUTE BOTTLENECK")}</span></div>
        </div>
        <div className="pop-hero-visual"><RegionalCommandMap market={market} company={company} /><div className="pop-map-caption"><span>{gameText("NORTH REGION / INFRASTRUCTURE NETWORK")}</span><span>{gameText("SCHEMATIC VIEW · NOT TO SCALE")}</span></div></div>
        <div className="pop-hero-progress"><span>{gameText("CAMPAIGN PROGRESS")}</span><strong>{Math.min(session.completedQuarters, GUIDED_CAMPAIGN_QUARTERS)} <small>/ {GUIDED_CAMPAIGN_QUARTERS}</small></strong><div className="pop-progress"><i style={{ width: `${Math.min(100, session.completedQuarters / GUIDED_CAMPAIGN_QUARTERS * 100)}%` }} /></div><small>{session.stage === 'sandbox' ? gameText('Opening complete · Continue freely') : `${GUIDED_CAMPAIGN_QUARTERS - session.completedQuarters} ${gameText('quarters remaining')}`}</small></div>
      </section>
          <section id="group-overview" className="pop-stat-grid">
        <StatCard label={gameText('MERIDIAN · CASH')} value={money(holdingCash)} note={`${gameText("Debt")} ${money(holdingDebt)}`} icon={Banknote} tone="good" />
        <StatCard label={gameText('NODEWORKS · CASH')} value={money(nodeworksCash)} note={`${gameText("Debt")} ${money(nodeworksDebt)}`} icon={Building2} />
        <StatCard label={gameText('EFFECTIVE CAPACITY')} value={`${operating?.effectiveCapacityMW.toFixed(1) ?? '—'} MW`} note={`${gameText("Delivered")} ${operating?.deliveredWorkloadMW.toFixed(1) ?? '—'} MW`} icon={Gauge} />
        <StatCard label={gameText('RELIABILITY')} value={company ? formatPercent(company.capacity.reliability, 2) : '—'} note={`${gameText("Utilization")} ${operating && operating.effectiveCapacityMW > 0 ? formatPercent(operating.deliveredWorkloadMW / operating.effectiveCapacityMW) : '—'}`} icon={ShieldCheck} tone="good" />
      </section>
          {!closed && state.groupManagementEnabled && !canManageCompany(state,'nodeworks') && <section className="pop-panel pop-identity"><h3>{gameText('NodeWorks management unavailable')}</h3><p>{gameText('You can continue managing other controlled subsidiaries.')}</p><button type="button" className="pop-secondary-button" onClick={()=>openCorporation('corporate-group')}>{gameText('GROUP PORTFOLIO')}</button></section>}
          {closed && <section className="pop-panel pop-administration-closed"><h2>{gameText('Campaign concluded')}</h2><p>{gameText('NodeWorks has ceased operations. The liquidation ledger is final; quarter progression is disabled because post-insolvency group play is not yet implemented.')}</p><button type="button" className="pop-primary" onClick={restartCampaign}>{gameText('Start a new campaign')}</button></section>}
          <div className="pop-command-shortcuts">
            <button type="button" onClick={() => navigate('events')}><RadioTower size={20}/><span><small>{gameText('World events')}</small><strong>{eventCount} {gameText('pending decisions')}</strong></span><ChevronRight size={16}/></button>
            <button type="button" onClick={() => openCorporation('commercial-portfolio')}><Building2 size={20}/><span><small>{gameText('Customer contracts')}</small><strong>{renewalCount} {gameText('Renewal window')}</strong></span><ChevronRight size={16}/></button>
            <button type="button" onClick={() => navigate('strategy')}><Radar size={20}/><span><small>{gameText('Active initiatives')}</small><strong>{active.size} {gameText('In progress')}</strong></span><ChevronRight size={16}/></button>
            <button type="button" onClick={() => openCorporation('finance')}><ShieldCheck size={20}/><span><small>{gameText('Executive crisis desk')}</small><strong>{crises.length} {gameText('Signals')}</strong></span><ChevronRight size={16}/></button>
          </div>
          {state.executiveManagement?.cto==='lena' && state.executiveManagement.offerQuarter===state.quarter && !state.executiveManagement.history.some(row=>['retain-cash','retain-options','release-cto','offer-expired'].includes(row.action)) && <section className="pop-panel pop-identity" data-testid="cto-briefing"><strong>{gameText('Competing employment offer')} · {gameText('Lena Orlova')}</strong><p>{gameText('Lena has a competing offer from Kestrel. Decide before this quarter closes. Without a retention agreement she will leave.')}</p><button type="button" className="pop-secondary-button" onClick={()=>openCorporation('executive-management')}>{gameText('Board of directors')}</button></section>}
          {state.competitiveTender && state.competitiveTender.closedQuarter===undefined && (state.competitiveTender.counterQuarter??state.competitiveTender.openedQuarter)===state.quarter && <section className="pop-panel pop-identity"><strong>{gameText('Competing offer for control')} · Apex Capital</strong><p>{gameText('Response deadline')}: {formatQuarter(state.quarter)}</p><button type="button" className="pop-secondary-button" onClick={()=>openCorporation('acquisition-market')}>{gameText('Review acquisition market')}</button></section>}
          {state.acquisitionMarket?.introducedQuarter===state.quarter && <section className="pop-panel pop-identity"><strong>{gameText('New acquisition opportunity')} · Vela Edge Systems</strong><button type="button" className="pop-secondary-button" onClick={()=>openCorporation('acquisition-market')}>{gameText('Review acquisition market')}</button></section>}
          <CampaignIdentityPanel state={state} compact onAdopt={(id) => { if (session.adoptAmbition(id)) setRevision((value) => value + 1); }}/>
          <CommandCenterBriefing state={state} report={currentReport} completedQuarters={session.completedQuarters} onOpenStrategy={() => navigate('strategy')} onOpenMarkets={() => navigate('markets')} onOpenCorporation={openCorporation}/>
        </>}
      <footer className="pop-footer"><span>POPOLY / {gameText("THE COMPUTE BOTTLENECK")}</span><span>{gameText("Simulation version")} {CAMPAIGN_SIMULATION_VERSION}</span><button type="button" onClick={restartCampaign}>{gameText("Restart campaign")}</button></footer>
    </main>
  </div>;
}
