import type {GameState} from '../domain/types';
import {powerPosition} from '../systems/powerIntegration';
import {gameText} from '../../i18n/game';
import {formatMoney,formatPercent} from './format';
export function PowerPositionPanel({state}:{state:GameState}){
 if(!state.regulatoryInfluence)return null;
 const p=powerPosition(state);
 const rows:[string,string][]=[
  ['Institutional access',p.access.toFixed(0)+'/100'],
  ['New firm-power commitments',gameText(p.reviewRestricted?'Restricted':'Not restricted')],
  ['Holding voting share',formatPercent(p.votingFraction)],
  ['Aurelia ownership',formatPercent(p.aureliaFraction)],
  ['NodeWorks dividends',gameText(p.dividendRestricted?'Restricted':'Not restricted')],
 ];
 if(state.stateProcurement)rows.push(['Public procurement receipts',formatMoney(p.publicPaidCents)],['Remaining public appropriation',formatMoney(p.publicRemainingCents)],['Public service quarters fulfilled',p.publicKept+'/'+p.publicObserved]);
 if(state.sovereignCapital)rows.push(['Sovereign conditions fulfilled',p.sovereignKept+'/'+p.sovereignObserved]);
 if(state.politicalInfluence)rows.push(['Shared headroom released',p.sharedReleasedMW.toFixed(2)+' MW']);
 if(state.strategicIntelligence)rows.push(['Forecasts matched / checked',p.forecastMatched+'/'+p.forecastChecked],['Confidentiality protection',gameText(p.protected?'Active this quarter':'Not active')],['Commercial confidentiality risk',gameText(p.exposure?'Elevated':'Normal')]);
 return <section className="pop-panel pop-identity" data-testid="power-position"><span className="pop-eyebrow">{gameText('POWER & INFLUENCE')}</span><h3>{gameText('Institutional position')}</h3><p>{gameText('A single view of verified obligations, control and institutional exposure. These are existing ledgers, not a separate influence currency.')}</p><div className="pop-power-ledger">{rows.map(([label,value])=><div className="pop-pulse-row" key={label}><span>{gameText(label)}</span><strong>{value}</strong></div>)}</div></section>;
}
