import type {GameState} from '../../domain/types';
import {narrativeIntelligence} from '../../systems/narrativeIntelligence';
import {getInitiativeDefinition} from '../../scenario/initiatives';
import {worldForecasts,type ForecastKind} from '../../systems/worldForecast';
import {gameText} from '../../../i18n/game';
import {formatQuarter,formatMoney,formatMW,formatEquipment} from '../format';
const copy:Record<ForecastKind,readonly [string,string]>={
 'renewal-window':['Renewal window approaching','Prepare contract pricing and capacity before negotiations open.'],
 'contract-expiry':['Contract expiry approaching','Review the service commitment and renewal options. Expiry does not guarantee a lost customer.'],
 'shipment-arrival':['Scheduled equipment arrival','Review the reserved delivery and keep a contingency for delays.'],
 'project-checkpoint':['Infrastructure risk checkpoint','Keep capital and leadership available for possible corrective work.'],
 'quanta-checkpoint':['Quanta validation checkpoint','Prepare for possible hardware recovery costs; delivery is not assured.'],
 'grid-watch':['Regional grid pressure','High current grid utilization warrants monitoring reserve power and flexible demand. No outage is predicted.'],
};
const evidenceLabels={'equipment-booked':'Equipment booking','payment-delay':'Grid payment delay','equipment-sold':'Commissioned equipment sale','no-signal':'No new public signal'} as const;
const assessments={expansion:'Possible capacity expansion',distress:'Possible financial pressure',mixed:'Mixed expansion and financial signals',insufficient:'Insufficient verified evidence'} as const;
const confidence={scheduled:'Scheduled commitment',conditional:'Conditional risk',watch:'Monitoring window'} as const;
export function ForecastPanel({state}:{state:GameState}){
 if(state.narrativeVersion!==1)return null;
 const signals=worldForecasts(state),intel=narrativeIntelligence(state);
 return <section id="world-forecast" className="pop-panel pop-identity" data-testid="world-forecast" tabIndex={-1}>
 <span className="pop-eyebrow">{gameText('FORWARD WATCH')}</span><h3>{gameText('Upcoming commitments and risks')}</h3><p>{gameText('Current evidence only. Dates are planning windows, not guaranteed future events.')}</p>
 {signals.length===0?<p>{gameText('No verified near-term signals.')}</p>:signals.map(s=><article className="pop-identity-quarter" data-testid={'forecast-'+s.kind} key={s.id}>
 <strong>{gameText(copy[s.kind][0])}</strong><small>{formatQuarter(s.fromQuarter)}{s.toQuarter!==s.fromQuarter?' – '+formatQuarter(s.toQuarter):''} · {gameText(confidence[s.confidence])}</small>
 <p>{gameText(copy[s.kind][1])}</p>
 <small>{gameText('Evidence')}: {state.organizations.find(o=>o.id===s.sourceId)?.name??gameText(getInitiativeDefinition(s.sourceId)?.name??s.sourceId)} · {formatQuarter(s.evidenceQuarter)}</small>
 {s.workloadMW!==undefined&&<small>{s.kind==='shipment-arrival'?formatEquipment(s.workloadMW):formatMW(s.workloadMW)}</small>}
 {s.riskPercent!==undefined&&<small>{gameText('Published checkpoint risk')}: {s.riskPercent}% · {gameText('Potential corrective cost')}: {formatMoney(s.reserveCents??0)}</small>}
 </article>)}
 {intel&&<article className="pop-identity-quarter" data-testid="forecast-intelligence">
 <strong>{gameText('Private intelligence assessment')}</strong>
 {intel.report&&<p>{gameText(assessments[intel.report.assessment])} · {gameText(intel.report.confidence==='moderate'?'Moderate confidence':'Limited confidence')} · {formatQuarter(intel.report.quarter)}</p>}
 {intel.forecast&&<p>{gameText('Forecast for')} {formatQuarter(intel.forecast.quarter+1)} · {gameText(evidenceLabels[intel.forecast.prediction])} · {gameText(intel.forecast.confidence==='moderate'?'Moderate confidence':'Limited confidence')} · {gameText(intel.forecast.resolution?(intel.forecast.resolution.matched?'Forecast matched':'Forecast missed'):'Awaiting observed evidence')}</p>}
 <p>{gameText('An analyst hypothesis is not a guarantee. Repeated coverage of the same observation is not independent evidence.')}</p>
 {intel.evidence.map(e=><small key={e.publicationId} data-publication-id={e.publicationId}>{e.kind==='payment-delay'?'Grid Bulletin':'Industrial Ledger'} · {gameText(evidenceLabels[e.kind])} · {formatQuarter(e.quarter)}</small>)}
 {intel.evidence.length>0&&<a href="#world-news">{gameText('Published news')}</a>}
 </article>}
 </section>;
}
