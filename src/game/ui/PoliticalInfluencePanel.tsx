import {useState} from 'react';
import type {GameState} from '../domain/types';
import {executePolicy,POLICY_FEE,RESERVE_MW,RELEASE_LIMIT_MW,type PolicyAction} from '../systems/politicalInfluence';
import {gameText} from '../../i18n/game';
import {formatMoney,formatQuarter, formatUnit } from './format';
const labels:Record<PolicyAction,string>={'public-brief':'Submit public policy brief','independent-study':'Commission independent feasibility study',abstain:'Abstain from consultation'};
export function PoliticalInfluencePanel({state,onAction}:{state:GameState;onAction:(q:number,a:PolicyAction)=>void}){
 const [choice,setChoice]=useState<PolicyAction|null>(null);
 const t=state.politicalInfluence,p=t?.submission,r=t?.resolution,m=state.regionalMarkets[0];
 if(!t)return null;
 const selected=choice&&executePolicy(state,state.quarter,choice);
 const unoffered=Math.max(0,(m?.availablePowerMW??0)-(m?.committedPowerMW??0)-(m?.immediateFirmPowerHeadroomMW??0));
 return <section className="pop-panel pop-identity" data-testid="political-influence">
  <span className="pop-eyebrow">{gameText('POLITICAL INFLUENCE')}</span><h3>{gameText('Regional grid policy consultation')}</h3>
  <p>{gameText('Meridian may advocate open access to existing unoffered grid capacity. Solara prioritizes a regional reserve. The authority decides at the next quarter boundary.')}</p>
  <div className="pop-pulse-row"><span>{gameText('Currently unoffered power')}</span><strong>{unoffered.toFixed(2)} {formatUnit('MW')}</strong></div>
  <div className="pop-pulse-row"><span>{gameText('Protected regional reserve')}</span><strong>{RESERVE_MW} {formatUnit('MW')}</strong></div>
  <div className="pop-pulse-row"><span>{gameText('Maximum shared release')}</span><strong>{RELEASE_LIMIT_MW} {formatUnit('MW')}</strong></div>
  {p?<article className="pop-identity-profile"><strong>{gameText(labels[p.action])} · {formatMoney(p.costCents)}</strong><p>{r?gameText(r.outcome==='open-access'?'Open access approved':r.outcome==='reserve-retained'?'Regional reserve retained':'No policy submission'):gameText('Awaiting policy resolution')}</p>{r&&<p>{formatQuarter(r.quarter)} · {gameText('Shared headroom released')}: {r.releasedMW.toFixed(2)} {formatUnit('MW')} · {gameText('Institutional access')}: {r.accessBefore} → {r.accessAfter}</p>}</article>: (['public-brief','independent-study','abstain'] as const).map(a=>{const option=executePolicy(state,state.quarter,a);return <article className="pop-identity-goal" key={a}><strong>{gameText(labels[a])}</strong><small>{formatMoney(a==='independent-study'?POLICY_FEE:0)}</small>{option.ok?<button type="button" className="pop-secondary-button" data-testid={'policy-action-'+a} onClick={()=>setChoice(a)}>{gameText('Review transaction')}</button>:<small>{gameText(option.issues[0]?.message??'')}</small>}</article>;})}
  {choice&&selected?.ok&&<article className="pop-identity-profile"><strong>{gameText(labels[choice])}</strong><p>{gameText('Independent analysis is paid regardless of the result. Any released capacity is shared, not reserved for Meridian.')}</p><button type="button" className="pop-primary" onClick={()=>{onAction(state.quarter,choice);setChoice(null);}}>{gameText('Confirm policy submission')}</button><button type="button" className="pop-secondary-button" onClick={()=>setChoice(null)}>{gameText('Cancel')}</button></article>}
 </section>;
}
