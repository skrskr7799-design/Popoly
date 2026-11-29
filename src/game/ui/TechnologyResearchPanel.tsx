import {SceneArt} from '../art/SceneArt';
import './world/world-desk.css';
import {useState} from 'react';
import type {GameState} from '../domain/types';
import type {QuarterReport} from '../systems/quarterReport';
import {energyEfficiency,researchOptions,type ResearchAction} from '../systems/technologyResearch';
import {gameText} from '../../i18n/game';
import {formatMoney,formatQuarter,formatPercent} from './format';

const labels:Record<ResearchAction,string>={'launch-research':'Commission proprietary research','deploy-patent':'Deploy proprietary technology','license-external':'License external technology','offer-license':'Offer nonexclusive patent license'};
export function TechnologyResearchPanel({state,report,onAction}:{state:GameState;report:QuarterReport;onAction:(q:number,a:ResearchAction)=>void}){
 const [choice,setChoice]=useState<ResearchAction|null>(null);
 const t=state.technologyResearch;if(!t)return null;
 const project=t.project,options=researchOptions(state),selected=options.find(o=>o.action===choice);
 const name=(id:string)=>state.organizations.find(o=>o.id===id)?.name??id;
 return <section className="pop-panel pop-identity" id="technology-research" data-testid="technology-research">
  <span className="pop-eyebrow">{gameText('TECHNOLOGY & RESEARCH')}</span><h3>{gameText('Energy-efficient compute')}</h3>
  <p>{gameText('Invest in proprietary technology or buy a proven external license. Lower physical consumption reduces energy invoices, not the available grid allocation.')}</p>
  <div className="pop-identity-metrics">
    <div><small>{gameText('NodeWorks energy reduction')}</small><strong data-testid="technology-nodeworks-reduction">{formatPercent(1-energyEfficiency(state,'nodeworks'),1)}</strong></div>
    <div><small>{gameText('Quarterly energy saving estimate')}</small><strong>{formatMoney(report.companies.find(c=>c.companyId==='nodeworks')?.operations.technologyEnergySavingsCents??0)}</strong></div>
    <div><small>{gameText('Patent licensing receipts')}</small><strong>{formatMoney(t.history.filter(r=>r.action==='license-patent').reduce((n,r)=>n+r.costCents,0))}</strong></div>
  </div>
  {project&&<article className="pop-identity-profile" data-testid="research-project">
    <div className="pop-world-incident-art"><SceneArt id={project.completedQuarter!==undefined?"event-technology-breakthrough":"research-lab"}/></div>
    <h3>{gameText(project.completedQuarter!==undefined?'Patent registered':state.quarter>=project.dueQuarter?'Research milestone delayed':'Research in progress')}</h3>
    <p>{gameText('Target milestone')}: {formatQuarter(project.dueQuarter)}</p>
    {project.completedQuarter!==undefined&&<p>{gameText('Patent owner')}: NodeWorks · {formatQuarter(project.completedQuarter)}</p>}
    {t.deployedQuarter!==undefined&&<p>{gameText('Proprietary technology deployed')} · {formatQuarter(t.deployedQuarter)}</p>}
    {t.offerQuarter!==undefined&&t.licenseQuarter===undefined&&<p>{gameText('Patent license offered; awaiting a funded buyer')} · {formatQuarter(t.offerQuarter)}</p>}
    {t.licenseQuarter!==undefined&&<p>{gameText('Nonexclusive patent license')}: Vela Edge Systems · {formatQuarter(t.licenseQuarter)}</p>}
  </article>}
  {t.externalQuarter!==undefined&&<p data-testid="external-technology-installed">{gameText('External technology deployed')} · {formatQuarter(t.externalQuarter)}</p>}
  {options.map(o=><div className="pop-identity-goal" key={o.action}><strong>{gameText(labels[o.action])}</strong>
    <small>{formatMoney(o.costCents)} · {gameText(o.action==='offer-license'?'Allow Vela to buy the technology for USD 100k':o.action==='launch-research'?'Two-quarter research target; possible one-quarter delay':o.action==='deploy-patent'?'12% reduction in energy consumption':'Immediate 8% reduction in energy consumption')}</small>
    {o.available?<button type="button" className="pop-secondary-button" data-testid={'research-action-'+o.action} onClick={()=>setChoice(o.action)}>{gameText('Review transaction')}</button>:<small>{gameText(o.reason)}</small>}
  </div>)}
  {selected?.available&&<article className="pop-identity-profile" data-testid="research-preview">
    <h3>{gameText(labels[selected.action])}</h3>
    <p>{selected.action==='offer-license'?gameText('No upfront payment. A funded license sale helps another operator reduce costs.'):<>NodeWorks → Silicon Vein · {formatMoney(selected.costCents)}</>}</p>
    <p>{gameText('The decision uses actual operating cash. Research does not reduce energy consumption before deployment.')}</p>
    <button type="button" className="pop-primary" data-testid="confirm-research" onClick={()=>{onAction(state.quarter,selected.action);setChoice(null);}}>{gameText('Confirm technology decision')}</button>
    <button type="button" className="pop-secondary-button" onClick={()=>setChoice(null)}>{gameText('Cancel')}</button>
  </article>}
  <h3>{gameText('Technology transaction history')}</h3>
  {t.history.slice().reverse().map(row=><article className="pop-identity-quarter" key={row.action}><strong>{formatQuarter(row.quarter)} · {gameText(row.action==='license-patent'?'Nonexclusive patent license':labels[row.action])}</strong><small>{name(row.fromId)} → {name(row.toId)} · {formatMoney(row.costCents)}</small></article>)}
 </section>;
}
