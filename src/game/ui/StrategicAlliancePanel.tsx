import {useState} from 'react';
import type {GameState} from '../domain/types';
import {signAlliance,ALLIANCE_TERM,ALLIANCE_TARGET_MW,ALLIANCE_DEPOSIT,ESCROW_ID} from '../systems/strategicAlliance';
import {gameText} from '../../i18n/game';
import {formatMoney,formatQuarter, formatUnit } from './format';

export function StrategicAlliancePanel({state,onSign}:{state:GameState;onSign:(q:number)=>void}){
 const [confirm,setConfirm]=useState(false),t=state.strategicAlliance;
 if(!t)return null;
 const a=t.agreement,option=signAlliance(state,state.quarter);
 return <section className="pop-panel pop-identity" data-testid="strategic-alliance">
  <span className="pop-eyebrow">{gameText('RELATIONSHIPS & ALLIANCES')}</span><h3>Asterion AI · Daniel Crow</h3>
  <p>{gameText('A binding performance promise earns trust through delivered service, not through a payment to the customer.')}</p>
  <div className="pop-identity-metrics">
   <div><small>{gameText('Performance deposit')}</small><strong>{formatMoney(ALLIANCE_DEPOSIT)}</strong></div>
   <div><small>{gameText('Agreement duration')}</small><strong>{ALLIANCE_TERM} {gameText('quarters')}</strong></div>
   <div><small>{gameText('Minimum delivered flexible workload')}</small><strong>{ALLIANCE_TARGET_MW} {formatUnit('MW')}</strong></div>
   <div><small>{gameText('Funds held in escrow')}</small><strong data-testid="alliance-escrow">{formatMoney(state.organizations.find(o=>o.id===ESCROW_ID)?.cashCents??0)}</strong></div>
  </div>
  {!a?<article className="pop-identity-profile"><h3>{gameText('Strategic service agreement')}</h3>
   <p>{gameText('Deliver the promised workload without service credits for three consecutive quarters. Success returns the deposit and improves future negotiations; failure forfeits it to Asterion.')}</p>
   {option.ok?<button type="button" className="pop-secondary-button" data-testid="review-alliance" onClick={()=>setConfirm(true)}>{gameText('Review transaction')}</button>:<small>{gameText(option.issues[0]?.message??'')}</small>}
   {confirm&&option.ok&&<div data-testid="alliance-preview"><p>{gameText('NodeWorks transfers the deposit into segregated escrow. Insolvency also forfeits the deposit. Existing contract terms are unchanged.')}</p><button type="button" className="pop-primary" data-testid="confirm-alliance" onClick={()=>{onSign(state.quarter);setConfirm(false);}}>{gameText('Sign strategic agreement')}</button><button type="button" className="pop-secondary-button" onClick={()=>setConfirm(false)}>{gameText('Cancel')}</button></div>}
  </article>:<article className="pop-identity-profile"><strong data-testid="alliance-status">{gameText(a.outcome==='fulfilled'?'Promise fulfilled':a.outcome==='breached'?'Promise broken':a.outcome==='insolvency'?'Agreement terminated by insolvency':'Agreement active')}</strong>
   <p>{formatQuarter(a.signedQuarter)} · {a.observations.length}/{ALLIANCE_TERM} {gameText('quarters')}</p>
   {a.observations.map(o=><div className="pop-pulse-row" key={o.quarter}><span>{formatQuarter(o.quarter)} · {gameText(o.kept?'Promise kept':'Promise broken')}</span><strong>{o.deliveredMW.toFixed(2)} {formatUnit('MW')}</strong></div>)}
   {a.outcome&&<p>{gameText(a.outcome==='fulfilled'?'Deposit returned to NodeWorks':'Deposit forfeited to Asterion')} · {formatMoney(a.depositCents)}</p>}
  </article>}
 </section>;
}
