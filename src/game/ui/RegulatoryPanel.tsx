import {NegotiationScene} from './characters/NegotiationScene';
import {useState} from 'react';
import type {GameState} from '../domain/types';
import {executeRegulatory,regulatoryPowerRestricted,COUNSEL_FEE,type RegulatoryAction} from '../systems/regulatoryInfluence';
import {gameText} from '../../i18n/game';
import {formatMoney,formatQuarter,formatPercent} from './format';
const labels:Record<RegulatoryAction,string>={transparency:'Submit transparent evidence',counsel:'Engage independent counsel',defer:'Defer response'};
export function RegulatoryPanel({state,onAction}:{state:GameState;onAction:(q:number,a:RegulatoryAction)=>void}){
 const [choice,setChoice]=useState<RegulatoryAction|null>(null);
 const t=state.regulatoryInfluence,r=t?.review,d=r?.decision;
 if(!t)return null;
 const selected=choice&&executeRegulatory(state,state.quarter,choice);
 return <section className="pop-panel pop-identity" data-testid="regulatory-influence">
  <NegotiationScene art={r&&!d?'event-regulatory-review':'financial-center'} kicker={gameText('POWER & INFLUENCE')} title={gameText('Regional infrastructure review')}/>
  <p>Inspector Ramos · {gameText('Regional Infrastructure Authority')}</p>
  <div className="pop-pulse-row"><span>{gameText('Institutional access')}</span><strong>{state.holding.institutionalAccess}/100</strong></div>
  {!r?<p>{gameText('No active regulatory review.')}</p>:<article className="pop-identity-profile">
   <strong>{formatQuarter(r.openedQuarter)}</strong>
   <div className="pop-pulse-row"><span>{gameText('Grid utilization at opening')}</span><strong>{formatPercent(r.gridUtilization)}</strong></div>
   <div className="pop-pulse-row"><span>{gameText('NodeWorks share of committed power')}</span><strong>{formatPercent(r.companyShare)}</strong></div>
   <div className="pop-pulse-row"><span>{gameText('Reliability at opening')}</span><strong>{formatPercent(r.reliability)}</strong></div>
   {d?<p>{gameText(d.outcome==='cleared'?'Review cleared':'Conditions imposed')} · {gameText(labels[d.action])} · {formatMoney(d.costCents)}</p>:<p>{gameText('The regulator evaluates reliability and concentration. Counsel cannot guarantee clearance.')}</p>}
   {regulatoryPowerRestricted(state)&&<p>{gameText('New firm-power initiatives are suspended during regulatory review or conditions.')}{d?.restrictedThroughQuarter!==undefined&&<> · {formatQuarter(d.restrictedThroughQuarter)}</>}</p>}
  </article>}
  {r&&!d&&(['transparency','counsel','defer'] as const).map(a=>{const option=executeRegulatory(state,state.quarter,a);return <div className="pop-identity-goal" key={a}><strong>{gameText(labels[a])}</strong><small>{formatMoney(a==='counsel'?COUNSEL_FEE:0)}</small>{option.ok?<button className="pop-secondary-button" type="button" data-testid={'regulatory-action-'+a} onClick={()=>setChoice(a)}>{gameText('Review transaction')}</button>:<small>{gameText(option.issues[0]?.message??'')}</small>}</div>;})}
  {choice&&selected&&selected.ok&&<article className="pop-identity-profile"><strong>{gameText(labels[choice])}</strong><p>{gameText('Counsel is paid independently of the decision. Existing power rights are preserved.')}</p><button type="button" className="pop-primary" onClick={()=>{onAction(state.quarter,choice);setChoice(null);}}>{gameText('Confirm regulatory response')}</button><button type="button" className="pop-secondary-button" onClick={()=>setChoice(null)}>{gameText('Cancel')}</button></article>}
 </section>;
}
