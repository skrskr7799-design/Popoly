import {SceneArt} from '../art/SceneArt';
import './world/world-desk.css';
import {useState} from 'react';
import type {GameState} from '../domain/types';
import {cyberMultiplier,executeCyber,PROTECTION_COST,RECOVERY_COST,type CyberAction} from '../systems/cyberResilience';
import {gameText} from '../../i18n/game';
import {formatMoney,formatQuarter,formatPercent} from './format';
const labels:Record<CyberAction,string>={prepare:'Invest in preventive resilience',isolate:'Isolate affected infrastructure',recover:'Fund accelerated recovery'};
export function CyberResiliencePanel({state,onAction}:{state:GameState;onAction:(q:number,a:CyberAction)=>void}){
 const [choice,setChoice]=useState<CyberAction|null>(null);
 const t=state.cyberResilience;if(!t)return null;
 const i=t.incident,m=cyberMultiplier(state),selected=choice===null?null:executeCyber(state,state.quarter,choice);
 return <section className="pop-panel pop-identity" data-testid="cyber-resilience">
  <span className="pop-eyebrow">{gameText('CYBERSECURITY & RESILIENCE')}</span><h3>{gameText('Infrastructure resilience')}</h3>
  <p>{gameText('Preventive resilience and incident response reduce operational disruption. They do not increase installed equipment or grid rights.')}</p>
  <div className="pop-identity-metrics"><div><small>{gameText('Preventive protection')}</small><strong data-testid="cyber-protection">{gameText(t.protectedQuarter!==undefined?'Prepared':'Not prepared')}</strong></div><div><small>{gameText('Incident reliability multiplier')}</small><strong>{formatPercent(m,1)}</strong></div></div>
  {i&&<article className="pop-identity-profile pop-cyber-feature" data-testid="pale-circuit-incident"><div className="pop-world-incident-art"><SceneArt id="event-cyber-incident"/></div><h3>Pale Circuit · {gameText(m<1?'Incident active':'Service restored')}</h3><p>{formatQuarter(i.quarter)} · {gameText('Fictional cyber disruption affects NodeWorks service delivery.')}</p>{i.response&&<p>{gameText(labels[i.response])} · {formatMoney(i.costCents??0)}</p>}</article>}
  {(!i?(['prepare'] as const):(['isolate','recover'] as const)).map(a=>{
    const option=executeCyber(state,state.quarter,a),cost=a==='prepare'?PROTECTION_COST:a==='recover'?RECOVERY_COST:0;
    return <div className="pop-identity-goal" key={a}><strong>{gameText(labels[a])}</strong><small>{formatMoney(cost)} · {gameText(a==='prepare'?'Reduce the severity of a future disruption.':a==='isolate'?'Accept deeper current disruption; avoid next-quarter disruption.':'Preserve more current service; avoid next-quarter disruption.')}</small>{option.ok?<button type="button" className="pop-secondary-button" data-testid={'cyber-action-'+a} onClick={()=>setChoice(a)}>{gameText('Review transaction')}</button>:<small>{gameText(option.issues[0]?.message??'')}</small>}</div>;
  })}
  {choice!==null&&selected?.ok&&<article className="pop-identity-profile" data-testid="cyber-preview"><strong>{gameText(labels[choice])}</strong><p>{gameText('The decision affects current service and actual company cash. Existing SLA terms remain binding.')}</p><button type="button" className="pop-primary" data-testid="confirm-cyber" onClick={()=>{onAction(state.quarter,choice);setChoice(null);}}>{gameText('Confirm resilience decision')}</button><button type="button" className="pop-secondary-button" onClick={()=>setChoice(null)}>{gameText('Cancel')}</button></article>}
 </section>;
}
