import type {GameState} from '../../domain/types';
import {grandTenderBrief} from '../../systems/grandTender';
import {gameText} from '../../../i18n/game';
import {formatMW,formatMoney,formatPercent,formatQuarter} from '../format';
const phases={buildup:'Tender announced',preparation:'Qualification preparation',bidding:'Bid window',decision:'Award review',closed:'Tender window ended'} as const;
const labels={capacity:'Uncommitted firm capacity',reliability:'Reliability',reputation:'Reputation',institutional:'Institutional access',reserve:'Tender liquidity reserve'} as const;
export function GrandTenderBrief({state}:{state:GameState}){
 const b=grandTenderBrief(state);if(!b)return null;
 const t=b.terms;
 return <section id="grand-tender" className="pop-panel pop-identity" data-testid="grand-tender" tabIndex={-1}>
 <span className="pop-eyebrow">ASTERION AI / KESTREL COMPUTE</span><h3>{gameText('Grand tender')}</h3>
 <p>{gameText(phases[b.phase])} · {formatQuarter(t.bidQuarter)} / {formatQuarter(t.decisionQuarter)}</p>
 <p>{gameText('Indicative procurement volume')}: {formatMW(t.volumeMW)} · {gameText('Maximum quarterly unit price')}: {formatMoney(t.ceilingCents)} / MW · {gameText('Service quarters')}: {t.serviceQuarters}</p>
 <p>{gameText('Firm workload takes priority over flexible demand. Actual demand and capacity must be checked again at award.')}</p>
 <strong data-testid="grand-qualification">{gameText(b.qualified?'Current requirements met':'Current requirements not met')}</strong>
 {b.checks.map(c=>{const fmt=c.id==='capacity'?formatMW:c.id==='reliability'?formatPercent:c.id==='reserve'?formatMoney:String;return <div className="pop-pulse-row" key={c.id} data-testid={'grand-check-'+c.id}><span>{gameText(labels[c.id])}</span><strong>{fmt(c.actual)} / {fmt(c.target)} · {gameText(c.met?'Met':'Not met')}</strong></div>;})}
 <small>{gameText(b.operational?'Operating control and obligations clear':'Operating control or financial obligations prevent qualification')}</small>
 <p>{gameText('Qualification is not an award. Contract bidding is not yet implemented in this experimental pass.')}</p>
 </section>;
}
