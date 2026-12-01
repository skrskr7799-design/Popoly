import type {GameState} from '../../domain/types';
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
const confidence={scheduled:'Scheduled commitment',conditional:'Conditional risk',watch:'Monitoring window'} as const;
export function ForecastPanel({state}:{state:GameState}){
 if(state.narrativeVersion!==1)return null;
 const signals=worldForecasts(state);
 return <section id="world-forecast" className="pop-panel pop-identity" data-testid="world-forecast" tabIndex={-1}>
 <span className="pop-eyebrow">{gameText('FORWARD WATCH')}</span><h3>{gameText('Upcoming commitments and risks')}</h3><p>{gameText('Current evidence only. Dates are planning windows, not guaranteed future events.')}</p>
 {signals.length===0?<p>{gameText('No verified near-term signals.')}</p>:signals.map(s=><article className="pop-identity-quarter" data-testid={'forecast-'+s.kind} key={s.id}>
 <strong>{gameText(copy[s.kind][0])}</strong><small>{formatQuarter(s.fromQuarter)}{s.toQuarter!==s.fromQuarter?' – '+formatQuarter(s.toQuarter):''} · {gameText(confidence[s.confidence])}</small>
 <p>{gameText(copy[s.kind][1])}</p>
 <small>{gameText('Evidence')}: {state.organizations.find(o=>o.id===s.sourceId)?.name??gameText(getInitiativeDefinition(s.sourceId)?.name??s.sourceId)} · {formatQuarter(s.evidenceQuarter)}</small>
 {s.workloadMW!==undefined&&<small>{s.kind==='shipment-arrival'?formatEquipment(s.workloadMW):formatMW(s.workloadMW)}</small>}
 {s.riskPercent!==undefined&&<small>{gameText('Published checkpoint risk')}: {s.riskPercent}% · {gameText('Potential corrective cost')}: {formatMoney(s.reserveCents??0)}</small>}
 </article>)}
 </section>;
}
