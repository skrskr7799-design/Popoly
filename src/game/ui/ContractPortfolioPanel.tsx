import {SceneArt} from '../art/SceneArt';
import './characters/negotiation-scene.css';
import { gameText } from '../../i18n/game';
import type { OperatingCompanyState, Organization } from '../domain/types';
import type { QuarterReport } from '../systems/quarterReport';
import { formatMoney, formatQuarter, formatUnit, formatMW } from './format';

export interface ContractRenewalDraft {
  enabled: boolean;
  priceDollars: string;
  workloadMW: string;
  termQuarters: string;
  acceptCounteroffer?: boolean;
}

function createRenewalDraft(companyContract: OperatingCompanyState['contracts'][number]): ContractRenewalDraft {
  return {
    enabled: false,
    priceDollars: String(companyContract.priceCentsPerMWQuarter / 100),
    workloadMW: String(companyContract.workloadMW),
    termQuarters: '4',
  };
}

export function ContractPortfolioPanel({
  company, organizations, report, drafts, onDraftChange,workloadTarget,onWorkloadTargetChange,
}: {
  company: OperatingCompanyState | undefined;
  organizations: Organization[];
  report: QuarterReport;
  workloadTarget:number|null;
  onWorkloadTargetChange:(target:number|null)=>void;
  drafts: Record<string, ContractRenewalDraft>;
  onDraftChange: (contractId: string, draft: ContractRenewalDraft) => void;
}) {
  if (!company) return null;

  const fulfilled = report.companies.find((item) => item.companyId === company.organizationId)
    ?.operations.fulfilledContracts ?? [];
  const renewalWindow = new Set(report.contractsInRenewalWindow ?? []);
  const contractedMW = company.contracts
    .filter((contract) => contract.flexibility === 'contracted')
    .reduce((sum, contract) => sum + contract.workloadMW, 0);
  const flexibleMW = company.contracts
    .filter((contract) => contract.flexibility === 'flexible')
    .reduce((sum, contract) => sum + contract.workloadMW, 0);

  const demand=contractedMW+flexibleMW;
  const effective=report.companies.find(c=>c.companyId===company.organizationId)?.operations.effectiveCapacityMW??0;
  const planned=workloadTarget??company.deliveredWorkloadMW;
  const attainable=Math.min(demand,effective);
  return <section id="commercial-portfolio" className="pop-panel pop-contract-panel">
    <div className="pop-section-title">
      <div><span className="pop-eyebrow">{gameText("COMMERCIAL PORTFOLIO")}</span><h2>{gameText("Customer contracts")}</h2></div>
      <span className="pop-pill">{company.contracts.length} {gameText('active agreements')}</span>
    </div>
    <p className="pop-panel-intro">
      {gameText("Contracted demand is fulfilled before flexible workload when capacity is scarce. Renewal windows are calculated from each agreement's notice period.")}
    </p>
    <div className="pop-contract-summary">
      <div><span>{gameText("Contracted demand")}</span><strong>{contractedMW.toFixed(1)} {formatUnit('MW')}</strong></div>
      <div><span>{gameText("Flexible workload")}</span><strong>{flexibleMW.toFixed(1)} {formatUnit('MW')}</strong></div>
      <div><span>{gameText("Delivered this quarter")}</span><strong>{report.companies.find((item) => item.companyId === company.organizationId)?.operations.deliveredWorkloadMW.toFixed(1) ?? '0.0'} {formatUnit('MW')}</strong></div>
    </div>
    {company.status!=='liquidated'&&<div className="pop-contract" data-testid="workload-planning">
      <strong>{gameText('Operating workload target')}</strong>
      <div className="pop-contract-metrics"><span><small>{gameText('Planned workload')}</small><strong data-testid="planned-workload">{formatMW(planned,2)}</strong></span><span><small>{gameText('Currently attainable workload')}</small><strong>{formatMW(attainable,2)}</strong></span></div>
      <p className="pop-muted">{gameText(planned+0.05<attainable?'Allocated demand and available capacity exceed the planned workload. Unused capacity earns no revenue.':'Actual delivery remains limited by allocated demand, capacity and disruptions.')}</p>
      <label className="pop-renewal-enable"><input data-testid="workload-target" type="range" min={0} max={demand} step="any" value={Math.min(demand,planned)} onChange={e=>onWorkloadTargetChange(Number(e.currentTarget.value))}/><span>{formatMW(planned,2)}</span></label>
      <button type="button" className="pop-secondary-button" data-testid="workload-fill" onClick={()=>onWorkloadTargetChange(demand)}>{gameText('Target all allocated demand')}</button>
      {workloadTarget!==null&&<button type="button" className="pop-quiet-button" onClick={()=>onWorkloadTargetChange(null)}>{gameText('Keep previous workload target')}</button>}
    </div>}
    <div className="pop-contract-list">
      {company.contracts.map((contract) => {
        const customer = organizations.find((item) => item.id === contract.customerId);
        const delivery = fulfilled.find((item) => item.contractId === contract.id);
        const deliveredMW = delivery?.deliveredMW ?? 0;
        const fill = contract.workloadMW > 0
          ? Math.min(100, Math.max(0, deliveredMW / contract.workloadMW * 100))
          : 0;
        const renewalDue = renewalWindow.has(contract.id);
        return <article className="pop-contract" id={`contract-${contract.id}`} key={contract.id}>
          <div className="pop-contract-heading">
            <div><strong>{customer?.name ?? contract.customerId}</strong><small>{contract.id}</small></div>
            <div className="pop-contract-tags">
              <span className="pop-pill">{gameText(contract.flexibility === 'contracted' ? 'Contracted' : 'Flexible')}</span>
              {renewalDue && <span className="pop-pill pop-pill-warn">{gameText("Renewal window")}</span>}
            </div>
          </div>
          <div className="pop-contract-metrics">
            <span><small>{gameText("Workload")}</small><strong>{contract.workloadMW.toFixed(1)} {formatUnit('MW')}</strong></span>
            <span><small>{gameText("Delivered")}</small><strong>{deliveredMW.toFixed(1)} {formatUnit('MW')}</strong></span>
            <span><small>{gameText("Price / MW-quarter")}</small><strong>{formatMoney(contract.priceCentsPerMWQuarter)}</strong></span>
            <span><small>{gameText("Term end")}</small><strong>{contract.termEndQuarter === undefined ? gameText('Rolling') : formatQuarter(contract.termEndQuarter)}</strong></span>
          </div>
          <div className="pop-contract-track"><i style={{ width: `${fill}%` }} /></div>
          {delivery && delivery.serviceCreditCents > 0 && <small className="pop-contract-credit">{gameText('Service credits')}: {formatMoney(delivery.serviceCreditCents)}</small>}
          {renewalDue && (() => {
            const draft = drafts[contract.id] ?? createRenewalDraft(contract);
            const counter = contract.renewalCounteroffer;
            const price=Number(draft.priceDollars)*100,volume=Number(draft.workloadMW);
            const nominalDelta=Math.round(price*volume-contract.priceCentsPerMWQuarter*contract.workloadMW);
            return <div className="pop-renewal-editor">
              {contract.customerId==='asterion-ai'&&<div className="pop-negotiation-brief"><div className="pop-negotiation-portrait"><SceneArt id="daniel-crow"/></div><div><strong>{gameText("Daniel Crow")}</strong><small>Asterion AI · {gameText("Procurement director")}</small><p>{gameText("Reliable compute at competitive terms.")}</p><small>{gameText("The customer may accept, counter, or reject the offer. A competing provider may win the renewal.")}</small></div></div>}
              {counter && counter.expiresQuarter === report.quarter && <div className="pop-contract">
                <strong>{gameText("Binding customer counteroffer")}</strong>
                <div className="pop-contract-metrics"><span><small>{gameText("Customer counterprice")}</small><strong>{formatMoney(counter.priceCentsPerMWQuarter)}</strong></span><span><small>{gameText("Workload")}</small><strong>{counter.workloadMW.toFixed(1)} {formatUnit('MW')}</strong></span><span><small>{gameText("New term")}</small><strong>{counter.termQuarters} {gameText("quarters")}</strong></span><span><small>{gameText("Expires after")}</small><strong>{formatQuarter(counter.expiresQuarter)}</strong></span></div>
                <p className="pop-muted">{gameText("Accept exact terms this quarter or negotiate a new proposal. An unused offer expires.")}</p>
                <button type="button" className="pop-secondary-button" onClick={() => onDraftChange(contract.id, { enabled: true, acceptCounteroffer: true, priceDollars: String(counter.priceCentsPerMWQuarter / 100), workloadMW: String(counter.workloadMW), termQuarters: String(counter.termQuarters) })}>{gameText(draft.acceptCounteroffer ? "Counteroffer selected" : "Accept counteroffer")}</button>
                {draft.acceptCounteroffer && <button type="button" className="pop-quiet-button" onClick={() => onDraftChange(contract.id, { ...draft, acceptCounteroffer: false })}>{gameText("Negotiate different terms")}</button>}
              </div>}
              <label className="pop-renewal-enable">
                <input type="checkbox" checked={draft.enabled}
                  onChange={(event) => onDraftChange(contract.id, { ...draft, enabled: event.currentTarget.checked, acceptCounteroffer: false })} />
                {gameText('Prepare renewal proposal')}
              </label>
              <div className="pop-renewal-fields">
                <label><span>{gameText("Offered price · USD / MW-quarter")}</span>
                  <input type="number" min="1" step="1000" value={draft.priceDollars} disabled={!draft.enabled || !!draft.acceptCounteroffer}
                    onChange={(event) => onDraftChange(contract.id, { ...draft, priceDollars: event.currentTarget.value })} />
                </label>
                <label><span>{gameText("Guaranteed workload · MW")}</span>
                  <input type="number" min="0.1" max={contract.workloadMW} step="0.1" value={draft.workloadMW} disabled={!draft.enabled || !!draft.acceptCounteroffer}
                    onChange={(event) => onDraftChange(contract.id, { ...draft, workloadMW: event.currentTarget.value })} />
                </label>
                <label><span>{gameText("New term")}</span>
                  <select value={draft.termQuarters} disabled={!draft.enabled || !!draft.acceptCounteroffer}
                    onChange={(event) => onDraftChange(contract.id, { ...draft, termQuarters: event.currentTarget.value })}>
                    {Array.from({ length: 7 }, (_, index) => index + 2).map((term) =>
                      <option key={term} value={term}>{term} {gameText('quarters')}</option>)}
                  </select>
                </label>
              </div>
              {draft.enabled&&Number.isSafeInteger(nominalDelta)&&price>0&&volume>0&&<p className="pop-muted" data-testid="renewal-revenue-delta">{gameText('Change in nominal quarterly revenue')}: {nominalDelta>0?'+':''}{formatMoney(nominalDelta)}. {gameText('Before delivery limits, SLA credits and costs.')}</p>}
              <small className="pop-renewal-note">{gameText("The customer may accept, counter, or reject the offer. A competing provider may win the renewal.")}</small>
            </div>;
          })()}
        </article>;
      })}
      {company.contracts.length === 0 && <p className="pop-muted">{gameText("No active customer contracts.")}</p>}
    </div>
  </section>;
}
