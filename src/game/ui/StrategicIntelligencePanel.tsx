import {useState} from 'react';
import type {GameState} from '../domain/types';
import {executeStrategicIntel,confidentialityRisk,protectionActive,FORECAST_FEE,PROTECTION_FEE,type StrategicIntelAction,type ForecastKind} from '../systems/strategicIntelligence';
import {gameText} from '../../i18n/game';
import {formatMoney,formatQuarter} from './format';
const labels:Record<StrategicIntelAction,string>={forecast:'Commission strategic forecast',protect:'Protect confidential commercial plans'};
const signal:Record<ForecastKind,string>={'equipment-booked':'Equipment booking','payment-delay':'Grid payment delay','equipment-sold':'Commissioned equipment sale','no-signal':'No new public signal'};
export function StrategicIntelligencePanel({state,onAction}:{state:GameState;onAction:(q:number,a:StrategicIntelAction)=>void}){
 const [choice,setChoice]=useState<StrategicIntelAction|null>(null);
 const t=state.strategicIntelligence;if(!t)return null;
 const selected=choice&&executeStrategicIntel(state,state.quarter,choice),f=t.forecasts.at(-1),e=t.exposures.at(-1);
 return <section className="pop-panel pop-identity" data-testid="strategic-intelligence">
  <span className="pop-eyebrow">{gameText('STRATEGIC INTELLIGENCE')}</span><h3>{gameText('Intelligence and counterintelligence')}</h3>
  <p>{gameText('Forecasts use published evidence only and are checked against the next quarter. Confidentiality protection applies only to the current quarter.')}</p>
  <div className="pop-pulse-row"><span>{gameText('Commercial confidentiality risk')}</span><strong>{gameText(confidentialityRisk(state)?'Elevated':'Normal')}</strong></div>
  <div className="pop-pulse-row"><span>{gameText('Confidentiality protection')}</span><strong>{gameText(protectionActive(state)?'Active this quarter':'Not active')}</strong></div>
  {(['forecast','protect'] as const).map(a=>{const option=executeStrategicIntel(state,state.quarter,a);return <article className="pop-identity-goal" key={a}><strong>{gameText(labels[a])}</strong><small>{formatMoney(a==='forecast'?FORECAST_FEE:PROTECTION_FEE)}</small>{option.ok?<button type="button" className="pop-secondary-button" data-testid={'strategic-intel-'+a} onClick={()=>setChoice(a)}>{gameText('Review transaction')}</button>:<small>{gameText(option.issues[0]?.message??'')}</small>}</article>;})}
  {choice&&selected?.ok&&<article className="pop-identity-profile"><strong>{gameText(labels[choice])}</strong><p>{gameText('Payment does not guarantee a correct forecast or additional demand.')}</p><button type="button" className="pop-primary" onClick={()=>{onAction(state.quarter,choice);setChoice(null);}}>{gameText('Confirm intelligence decision')}</button><button type="button" className="pop-secondary-button" onClick={()=>setChoice(null)}>{gameText('Cancel')}</button></article>}
  {f&&<article className="pop-identity-profile"><strong>{gameText('Forecast for')} {formatQuarter(f.quarter+1)} · {gameText(signal[f.prediction])}</strong><p>{gameText('Confidence')}: {gameText(f.confidence==='limited'?'Limited':'Moderate')} · {gameText(f.resolution?(f.resolution.matched?'Forecast matched':'Forecast missed'):'Awaiting observed evidence')}</p>{f.evidence.map(v=><small key={v.quarter+v.kind}>{formatQuarter(v.quarter)} · {gameText(signal[v.kind])}</small>)}{f.resolution?.signals.map(v=><small key={'observed-'+v.kind}>{gameText('Reported')} · {gameText(signal[v.kind])}</small>)}</article>}
  {e&&<article className="pop-identity-quarter"><strong>{formatQuarter(e.quarter)} · {gameText(e.pressureApplied?'Additional competitive pressure observed':e.risk&&e.protected?'Confidentiality safeguard active':'No additional pressure observed')}</strong></article>}
 </section>;
}
