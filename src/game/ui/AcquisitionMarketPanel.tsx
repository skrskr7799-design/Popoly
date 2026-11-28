import { useState } from 'react';
import type { GameState } from '../domain/types';
import type { QuarterReport } from '../systems/quarterReport';
import { acquisitionOptions, velaControl, VELA_ID, type AcquisitionAction } from '../systems/acquisitions';
import { gameText } from '../../i18n/game';
import { formatMoney, formatPercent, formatQuarter } from './format';
const labels:Record<AcquisitionAction,string>={'friendly-control':'Negotiate controlling stake','minority-block':'Acquire minority block','contested-tender':'Launch premium tender','dispose-block':'Dispose of share block'};
export function AcquisitionMarketPanel({state,report,onExecute}:{state:GameState;report:QuarterReport;onExecute:(q:number,a:AcquisitionAction)=>void}){
  const [choice,setChoice]=useState<AcquisitionAction|null>(null);
  const market=state.acquisitionMarket,company=state.operatingCompanies.find(c=>c.organizationId===VELA_ID);
  if(!market||!company)return null;
  const org=state.organizations.find(o=>o.id===VELA_ID)!;
  const name=(id:string)=>state.organizations.find(o=>o.id===id)?.name??id;
  const holding=state.holding.organizationId;
  const owners=state.ownership.filter(o=>o.companyId===VELA_ID&&o.shares>0);
  const fraction=(owners.find(o=>o.ownerId===holding)?.votingShares??0)/company.issuedShares;
  const operations=report.companies.find(c=>c.companyId===VELA_ID)?.operations;
  const options=acquisitionOptions(state),selected=options.find(o=>o.action===choice);
  return <section className="pop-panel pop-identity" id="acquisition-market" data-testid="acquisition-market">
    <span className="pop-eyebrow">{gameText('MERGERS & ACQUISITIONS')}</span>
    <h3>{org.name}</h3>
    <p>{gameText(velaControl(state)?(state.groupManagementEnabled?'Controlled subsidiary':'Controlled investment — integration pending'):'Independent acquisition target')}</p>
    <div className="pop-identity-metrics">
      <div><small>{gameText('Voting rights')}</small><strong data-testid="vela-voting-share">{formatPercent(fraction,2)}</strong></div>
      <div><small>{gameText('Company cash')}</small><strong>{formatMoney(org.cashCents)}</strong></div>
      <div><small>{gameText('Quarterly revenue estimate')}</small><strong>{formatMoney(operations?.revenueCents??0)}</strong></div>
      <div><small>{gameText('Operating cash contribution')}</small><strong>{formatMoney(operations?.operatingCashContributionCents??0)}</strong></div>
      <div><small>{gameText('Grid allocation')}</small><strong>{company.capacity.gridAllocationMW} MW</strong></div>
    </div>
    <p>{gameText('Buying shares transfers cash to the selling shareholder, not to the acquired company. Its operating cash remains legally separate.')}</p>
    <h3>{gameText('Shareholder register')}</h3>
    {owners.map(o=><div className="pop-pulse-row" key={o.ownerId}><span>{name(o.ownerId)}</span><strong>{formatPercent(o.shares/company.issuedShares,2)}</strong></div>)}
    <div className="pop-identity-goals">
      {options.map(o=><div className="pop-identity-goal" key={o.action}><strong>{gameText(labels[o.action])}</strong><small>{o.terms.shares.toLocaleString('en-GB')} {gameText('shares')} · {formatMoney(o.terms.shares*o.terms.price)}</small>
        {o.available?<button type="button" className="pop-secondary-button" data-testid={'acquisition-action-'+o.action} onClick={()=>setChoice(o.action)}>{gameText('Review transaction')}</button>:<small>{gameText(o.reason)}</small>}
      </div>)}
    </div>
    {selected?.record&&selected.available&&<article className="pop-identity-profile" data-testid="acquisition-preview">
      <h3>{gameText(labels[selected.action])}</h3>
      <p>{name(selected.record.fromId)} → {name(selected.record.toId)} · {selected.record.shares.toLocaleString('en-GB')} {gameText('shares')}</p>
      <p>{gameText('Cash consideration')}: {name(selected.record.toId)} → {name(selected.record.fromId)} · {formatMoney(selected.record.costCents)}</p>
      <strong>{gameText(selected.record.controlAfter?'Controlling stake after settlement':'Minority position after settlement')}</strong>
      <button type="button" className="pop-primary" data-testid="confirm-acquisition" onClick={()=>{onExecute(state.quarter,selected.action);setChoice(null);}}>{gameText('Confirm acquisition transaction')}</button>
      <button type="button" className="pop-secondary-button" onClick={()=>setChoice(null)}>{gameText('Cancel')}</button>
    </article>}
    <h3>{gameText('Acquisition history')}</h3>
    {market.history.slice().reverse().map(row=><article className="pop-identity-quarter" key={row.quarter} data-testid={'acquisition-record-'+row.quarter}><strong>{formatQuarter(row.quarter)} · {gameText(labels[row.action])}</strong><small>{row.shares.toLocaleString('en-GB')} {gameText('shares')} · {formatMoney(row.costCents)}</small></article>)}
  </section>;
}
