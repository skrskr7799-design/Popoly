import type {GameState} from '../domain/types';
import {livingWorldSignals,LIVING_WORLD_START,type WorldSignalKind} from '../systems/livingWorld';
import {gameText} from '../../i18n/game';
import {formatQuarter} from './format';

const copy:Record<WorldSignalKind,string>={
 'press-unresolved':'Unresolved coverage may weaken customer confidence',
 'press-disclosed':'Disclosure may soften the commercial impact of coverage',
 'press-audited':'Independent assurance may limit the commercial impact',
 'press-silence':'Unanswered coverage may weaken customer confidence',
 'service-kept':'Daniel Crow remembers reliable delivery',
 'service-shortfall':'Daniel Crow remembers a service failure',
 'alliance-kept':'Observed alliance performance may strengthen cooperation',
 'alliance-broken':'A failed alliance may weaken cooperation',
 'rival-payment-delay':'Published grid-payment delay may weaken Kestrel’s position',
};
export function LivingWorldPanel({state}:{state:GameState}){
 if(!state.campaignIdentity||!state.marketIntelligence||state.quarter<LIVING_WORLD_START)return null;
 const signals=livingWorldSignals(state);
 return <section className="pop-panel pop-identity" data-testid="living-world-integration">
  <span className="pop-eyebrow">{gameText('LIVING WORLD')}</span>
  <h3>{gameText('Commercial consequences')}</h3>
  <p>{gameText('Recent observed events may affect future flexible demand. Effects fade over three quarters; orders remain competitive and capacity-limited.')}</p>
  {signals.length===0?<p>{gameText('No recent verified consequences.')}</p>:signals.map(signal=><article className="pop-identity-quarter" key={signal.kind}><strong>{gameText(copy[signal.kind])}</strong><small>{formatQuarter(signal.quarter)}</small></article>)}
 </section>;
}
