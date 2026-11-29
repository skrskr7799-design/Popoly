import { tenderTerms, tenderPrice, TENDER_SHARES, valuation, type TenderAction } from '../systems/competitiveTender';
import { useState } from 'react';
import type { GameState } from '../domain/types';
import type { QuarterReport } from '../systems/quarterReport';
import { acquisitionOptions, velaControl, VELA_ID, type AcquisitionAction } from '../systems/acquisitions';
import { gameText } from '../../i18n/game';
import { formatMoney, formatPercent, formatQuarter, formatUnit } from './format';
const labels:Record<AcquisitionAction,string>={'friendly-control':'Negotiate controlling stake','minority-block':'Acquire minority block','contested-tender':'Launch premium tender','dispose-block':'Dispose of share block'};
const tenderLabels:Record<TenderAction,string>={'base-bid':'Submit reference bid','premium-bid':'Submit premium bid','accept-counter':'Accept binding counteroffer','withdraw':'Withdraw from tender'};
export function AcquisitionMarketPanel({state,report,onExecute,onTender}:{state:GameState;report:QuarterReport;onExecute:(q:number,a:AcquisitionAction)=>void;onTender:(q:number,a:TenderAction)=>void}){
  const [choice,setChoice]=useState<AcquisitionAction|null>(null);
  const [bid,setBid]=useState<TenderAction|null>(null);
  const terms=tenderTerms(state),selectedBid=terms.find(t=>t.action===bid),tender=state.competitiveTender;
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
      <div><small>{gameText('Grid allocation')}</small><strong>{company.capacity.gridAllocationMW} {formatUnit('MW')}</strong></div>
    </div>
    <p>{gameText('Buying shares transfers cash to the selling shareholder, not to the acquired company. Its operating cash remains legally separate.')}</p>
    <div className="pop-identity-goal"><small>{gameText('Indicative equity valuation')}</small><strong>{formatMoney(valuation(state))}</strong><small>{gameText('Eight quarterly operating contributions plus cash less debt; indicative range, not a market quote.')}</small></div>
    {tender&&<article className="pop-identity-profile" data-testid="competitive-tender">
      <span className="pop-eyebrow">APEX CAPITAL · {gameText('COMPETITIVE TENDER')}</span>
      <h3>{gameText(tender.outcome==='meridian'?'Meridian won the tender':tender.outcome==='apex'?'Apex won the tender':tender.outcome==='no-sale'?'Tender closed without sale':tender.counterQuarter?'Seller counteroffer':'Competing offer for control')}</h3>
      <div className="pop-identity-metrics">
        <div><small>{gameText('Reference valuation at opening')}</small><strong>{formatMoney(tender.valuationCents)}</strong></div>
        <div><small>{gameText('Offered block')}</small><strong>{TENDER_SHARES.toLocaleString('en-GB')} {gameText('shares')}</strong></div>
        <div><small>{gameText('Rival consideration')}</small><strong>{formatMoney(TENDER_SHARES*tenderPrice(tender,'rival'))}</strong></div>
      </div>
      {tender.closedQuarter===undefined?<><p>{gameText('The founder will reject a reference bid below the competing offer. A counteroffer opens next quarter at a higher price. Withdrawal or expiry awards the block to the funded rival.')}</p><p>{gameText('Response deadline')}: {formatQuarter(tender.counterQuarter??tender.openedQuarter)}</p>
      {terms.map(term=><div className="pop-identity-goal" key={term.action}><strong>{gameText(tenderLabels[term.action])}</strong><small>{formatMoney(term.priceCents*TENDER_SHARES)}</small><button type="button" className="pop-secondary-button" data-testid={'tender-'+term.action} disabled={!term.available} onClick={()=>setBid(term.action)}>{gameText('Review transaction')}</button></div>)}
      {selectedBid?.available&&<section className="pop-identity-profile" data-testid="tender-preview"><strong>{gameText(tenderLabels[selectedBid.action])}</strong><p>{gameText(selectedBid.action==='base-bid'?'Reference bid is below the competing offer; no payment on rejection.':selectedBid.action==='withdraw'?'Apex will attempt to close the competing purchase.':'Settlement transfers the offered shares and consideration immediately.')}</p><button type="button" className="pop-primary" data-testid="confirm-tender" onClick={()=>{onTender(state.quarter,selectedBid.action);setBid(null);}}>{gameText('Confirm tender response')}</button><button type="button" className="pop-secondary-button" onClick={()=>setBid(null)}>{gameText('Cancel')}</button></section>}</>:<p>{formatQuarter(tender.closedQuarter)} · {tender.sale?formatMoney(tender.sale.costCents):gameText('No transaction')}</p>}
    </article>}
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
