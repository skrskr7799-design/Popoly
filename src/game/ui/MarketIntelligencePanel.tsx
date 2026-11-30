import {useState} from 'react';
import type {GameState} from '../domain/types';
import {executeIntelligence,latestDossier,RESEARCH_FEE,OUTREACH_FEE,type IntelligenceAction} from '../systems/marketIntelligence';
import {gameText} from '../../i18n/game';
import {formatMoney,formatQuarter, formatUnit } from './format';
const labels:Record<IntelligenceAction,string>={research:'Commission market intelligence',outreach:'Fund customer continuity proposal'};
const assessments={expansion:'Possible capacity expansion',distress:'Possible financial pressure',mixed:'Mixed expansion and financial signals',insufficient:'Insufficient verified evidence'};
export function MarketIntelligencePanel({state,onAction}:{state:GameState;onAction:(q:number,a:IntelligenceAction)=>void}){
 const [choice,setChoice]=useState<IntelligenceAction|null>(null),t=state.marketIntelligence;
 if(!t)return null;
 const d=latestDossier(state),selected=choice===null?null:executeIntelligence(state,state.quarter,choice);
 return <section className="pop-panel pop-identity" data-testid="market-intelligence">
  <span className="pop-eyebrow">{gameText('MARKET INTELLIGENCE')}</span><h3>Kestrel Compute</h3>
  <p>{gameText('Independent analysis uses dated supplier and grid evidence, not confidential balances. A commercial proposal may fail even after payment.')}</p>
  {d&&<article className="pop-identity-profile" data-testid="intelligence-dossier"><h3>{gameText(assessments[d.assessment])}</h3>
  <p>{formatQuarter(d.quarter)} · {gameText(d.confidence==='moderate'?'Moderate confidence':'Limited confidence')} · {gameText(d.quarter===state.quarter?'Current report':'Outdated for new outreach')}</p>
  {d.evidence.map(e=><div className="pop-pulse-row" key={e.quarter+e.kind}><span>{gameText(e.kind==='equipment-booked'?'Supplier confirmed an equipment booking':e.kind==='equipment-sold'?'Supplier confirmed a commissioned equipment sale':'Grid bulletin reported a delayed payment')}</span><small>{formatQuarter(e.quarter)}</small></div>)}
  {d.outreach&&<p data-testid="intelligence-outreach-status">{gameText(d.outreach.resolvedQuarter===undefined?'Proposal awaiting customer allocation':(d.outreach.allocatedMW??0)>(d.outreach.baselineMW??0)+1e-8?'Additional flexible demand allocated':'No incremental allocation')}{d.outreach.resolvedQuarter!==undefined&&<> · {(Math.max(0,(d.outreach.allocatedMW??0)-(d.outreach.baselineMW??0))).toFixed(2)} {formatUnit('MW')}</>}</p>}
  </article>}
  {(['research','outreach'] as const).map(a=>{const option=executeIntelligence(state,state.quarter,a);return <div className="pop-identity-goal" key={a}><strong>{gameText(labels[a])}</strong><small>{formatMoney(a==='research'?RESEARCH_FEE:OUTREACH_FEE)}</small>{option.ok?<button type="button" className="pop-secondary-button" data-testid={'intelligence-action-'+a} onClick={()=>setChoice(a)}>{gameText('Review transaction')}</button>:<small>{gameText(option.issues[0]?.message??'')}</small>}</div>;})}
  {choice!==null&&selected?.ok&&<article className="pop-identity-profile" data-testid="intelligence-preview"><strong>{gameText(labels[choice])}</strong><p>{gameText('The fee is nonrefundable. No fixed customer contracts or capacity rights are transferred.')}</p><button type="button" className="pop-primary" data-testid="confirm-intelligence" onClick={()=>{onAction(state.quarter,choice);setChoice(null);}}>{gameText('Confirm intelligence decision')}</button><button type="button" className="pop-secondary-button" onClick={()=>setChoice(null)}>{gameText('Cancel')}</button></article>}
  <h3>{gameText('Intelligence archive')}</h3>
  {t.dossiers.slice(-8).reverse().map(row=><div className="pop-pulse-row" key={row.quarter}><span>{formatQuarter(row.quarter)}</span><strong>{gameText(assessments[row.assessment])}</strong></div>)}
 </section>;
}
