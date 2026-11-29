import {useState} from 'react';
import type {GameState} from '../domain/types';
import {executeStateBid,STATE_MW,STATE_TERM,STATE_PRICES,type StateBid} from '../systems/stateContracts';
import {gameText} from '../../i18n/game';
import {formatMoney,formatQuarter, formatUnit } from './format';
const labels:Record<StateBid,string>={competitive:'Competitive public bid',standard:'Standard public bid',pass:'Decline participation'};
export function StateProcurementPanel({state,onBid}:{state:GameState;onBid:(q:number,bid:StateBid)=>void}){
 const [choice,setChoice]=useState<StateBid|null>(null);
 const t=state.stateProcurement,d=t?.decision;
 if(!t)return null;
 const selected=choice&&executeStateBid(state,state.quarter,choice);
 return <section className="pop-panel pop-identity" data-testid="state-procurement">
  <span className="pop-eyebrow">{gameText('PUBLIC PROCUREMENT')}</span><h3>Regional Digital Services Agency</h3>
  <p>{gameText('Public compute services require reliable delivery, institutional standing and available capacity. A lower bid may improve competitiveness but reduces revenue.')}</p>
  <div className="pop-pulse-row"><span>{gameText('Reserved workload')}</span><strong>{STATE_MW} {formatUnit('MW')}</strong></div>
  <div className="pop-pulse-row"><span>{gameText('Service term')}</span><strong>{STATE_TERM} {gameText('quarters')}</strong></div>
  <div className="pop-pulse-row"><span>{gameText('Public appropriation')}</span><strong>{formatMoney(t.appropriationCents)}</strong></div>
  {d?<article className="pop-identity-profile"><strong>{gameText(d.outcome==='awarded'?'Public contract awarded':d.outcome==='declined'?'Public bid declined':'Procurement participation declined')}</strong><p>{gameText(labels[d.bid])} · {formatQuarter(d.quarter)}</p>{d.outcome==='awarded'&&<p>{formatMoney(d.priceCents)} / {formatUnit('MW')} · {gameText('per quarter')}</p>}{t.completedQuarter!==undefined&&<p>{gameText('Public service term completed')}</p>}</article>: (['competitive','standard','pass'] as const).map(bid=>{const option=executeStateBid(state,state.quarter,bid);return <div className="pop-identity-goal" key={bid}><strong>{gameText(labels[bid])}</strong>{bid!=='pass'&&<small>{formatMoney(STATE_PRICES[bid])} / {formatUnit('MW')} · {gameText('per quarter')}</small>}{option.ok?<button type="button" className="pop-secondary-button" data-testid={'public-bid-'+bid} onClick={()=>setChoice(bid)}>{gameText('Review transaction')}</button>:<small>{gameText(option.issues[0]?.message??'')}</small>}</div>;})}
  {choice&&selected?.ok&&<article className="pop-identity-profile"><strong>{gameText(labels[choice])}</strong><p>{gameText('A successful bid reserves real capacity. Only delivered services are paid, with credits for SLA failure.')}</p><button type="button" className="pop-primary" onClick={()=>{onBid(state.quarter,choice);setChoice(null);}}>{gameText('Confirm public bid')}</button><button type="button" className="pop-secondary-button" onClick={()=>setChoice(null)}>{gameText('Cancel')}</button></article>}
  {t.observations.map(o=><article className="pop-identity-quarter" key={o.quarter}><strong>{formatQuarter(o.quarter)} · {gameText(o.kept?'Public service fulfilled':'Public service shortfall')}</strong><small>{o.deliveredMW.toFixed(2)} {formatUnit('MW')} · {formatMoney(o.paidCents)} · {gameText('Service credits')}: {formatMoney(o.serviceCreditCents)}</small></article>)}
 </section>;
}
