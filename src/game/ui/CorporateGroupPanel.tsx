import {useState} from 'react';
import type {GameState} from '../domain/types';
import type {QuarterReport} from '../systems/quarterReport';
import {groupPortfolio, groupOptions, type GroupAction} from '../systems/corporateGroup';
import {VELA_ID} from '../systems/acquisitions';
import {gameText} from '../../i18n/game';
import {formatMoney,formatPercent,formatQuarter, formatUnit } from './format';
const labels:Record<GroupAction,string>={'capital-support':'Non-dilutive capital support','dividend':'Subsidiary dividend','resilience-upgrade':'Fund subsidiary resilience upgrade','conserve-workload':'Conserve workload at 1 MW','restore-workload':'Restore contracted workload'};
export function CorporateGroupPanel({state,report,onExecute}:{state:GameState;report:QuarterReport;onExecute:(q:number,id:string,action:GroupAction)=>void}){
 const [selected,setSelected]=useState('nodeworks');
 const [choice,setChoice]=useState<GroupAction|null>(null);
 if(!state.groupManagementEnabled)return null;
 const portfolio=groupPortfolio(state,report),company=portfolio.companies.find(c=>c.id===selected)??portfolio.companies[0];
 const name=(id:string)=>state.organizations.find(o=>o.id===id)?.name??id;
 const options=company?.id===VELA_ID?groupOptions(state,company.id):[];
 const preview=options.find(o=>o.action===choice);
 return <section className="pop-panel pop-identity" id="corporate-group" data-testid="corporate-group">
   <span className="pop-eyebrow">{gameText('GROUP PORTFOLIO')}</span><h3>Meridian Group</h3>
   <div className="pop-identity-metrics">
     <div><small>{gameText('Controlled companies')}</small><strong data-testid="group-controlled-count">{portfolio.controlledCount}</strong></div>
     <div><small>{gameText('Holding cash')}</small><strong>{formatMoney(portfolio.holdingCashCents)}</strong></div>
     <div><small>{gameText('Consolidated cash — not pooled')}</small><strong>{formatMoney(portfolio.consolidatedCashCents)}</strong></div>
     <div><small>{gameText('Consolidated debt')}</small><strong>{formatMoney(portfolio.consolidatedDebtCents)}</strong></div>
     <div><small>{gameText('Consolidated revenue estimate')}</small><strong>{formatMoney(portfolio.revenueCents)}</strong></div>
     <div><small>{gameText('Effective capacity')}</small><strong>{portfolio.effectiveMW.toFixed(2)} {formatUnit('MW')}</strong></div>
   </div>
   <p>{gameText('Controlled entities are included in full; minority investments are excluded. Consolidated cash is not available holding cash.')}</p>
   <div className="pop-identity-goals">{portfolio.companies.map(c=><button type="button" className="pop-secondary-button" key={c.id} data-testid={'select-company-'+c.id} aria-pressed={company?.id===c.id} onClick={()=>{setSelected(c.id);setChoice(null);}}>{c.name} · {formatPercent(c.votingShare,2)} · {gameText(c.controlled?'Controlled':'Independent')}</button>)}</div>
   {company&&<article className="pop-identity-profile" data-testid="selected-subsidiary">
     <h3>{company.name}</h3><p>{gameText(company.manageable?'Management authority active':'No direct management authority')}</p>
     <div className="pop-identity-metrics"><div><small>{gameText('Company cash')}</small><strong>{formatMoney(company.cashCents)}</strong></div><div><small>{gameText('Quarterly revenue estimate')}</small><strong>{formatMoney(company.revenueCents)}</strong></div><div><small>{gameText('Operating cash contribution')}</small><strong>{formatMoney(company.contributionCents)}</strong></div><div><small>{gameText('Effective capacity')}</small><strong>{company.effectiveMW.toFixed(2)} {formatUnit('MW')}</strong></div><div><small>{gameText('Reliability')}</small><strong>{formatPercent(company.reliability,2)}</strong></div><div><small>{gameText('Workload')}</small><strong>{company.workloadMW.toFixed(2)} {formatUnit('MW')}</strong></div></div>
     {company.id==='nodeworks'&&<p>{gameText('NodeWorks uses the existing strategy, commercial and finance workspaces.')}</p>}
     {company.id===VELA_ID&&<><h4>{gameText('Subsidiary decisions')}</h4>{options.map(o=><div key={o.action} className="pop-identity-goal"><strong>{gameText(labels[o.action])}</strong>{o.available?<button type="button" className="pop-secondary-button" data-testid={'group-action-'+o.action} onClick={()=>setChoice(o.action)}>{gameText('Review transaction')}</button>:<small>{gameText(o.reason)}</small>}</div>)}</>}
     {preview?.available&&preview.record&&<section className="pop-identity-profile" data-testid="group-preview"><h4>{gameText(labels[preview.action])}</h4>
       {preview.record.transfers.map(t=><div className="pop-pulse-row" key={t.fromId+':'+t.toId}><span>{name(t.fromId)} → {name(t.toId)}</span><strong>{formatMoney(t.cents)}</strong></div>)}
       {preview.action==='capital-support'&&<p>{gameText('The contribution does not issue shares; minority owners also benefit.')}</p>}
       {preview.record.completionQuarter!==undefined&&<p>{gameText('Scheduled completion')}: {formatQuarter(preview.record.completionQuarter)} · +0.5 {formatUnit('pp')}</p>}
       <button type="button" className="pop-primary" data-testid="confirm-group-action" onClick={()=>{onExecute(state.quarter,company.id,preview.action);setChoice(null);}}>{gameText('Confirm subsidiary decision')}</button><button type="button" className="pop-secondary-button" onClick={()=>setChoice(null)}>{gameText('Cancel')}</button>
     </section>}
   </article>}
   <h3>{gameText('Subsidiary transaction history')}</h3>
   {(state.groupHistory??[]).slice().reverse().map(row=><article className="pop-identity-quarter" key={row.quarter} data-testid={'group-record-'+row.quarter}><strong>{formatQuarter(row.quarter)} · {name(row.companyId)} · {gameText(labels[row.action])}</strong>{row.transfers.map(t=><small key={t.fromId+':'+t.toId}>{name(t.fromId)} → {name(t.toId)} · {formatMoney(t.cents)}</small>)}{row.completionQuarter!==undefined&&<small>{gameText(row.completedQuarter!==undefined?'Project completed':'Scheduled completion')} · {formatQuarter(row.completedQuarter??row.completionQuarter)}</small>}</article>)}
 </section>;
}
