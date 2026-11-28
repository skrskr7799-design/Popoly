import {useState} from 'react';
import type {GameState} from '../domain/types';
import {AUDIT_COST,executePress,pendingPress,type PressAction,type StoryKind} from '../systems/pressReputation';
import {gameText} from '../../i18n/game';
import {formatMoney,formatQuarter} from './format';
const headlines:Record<StoryKind,string>={
 'cyber-incident':'Pale Circuit disruption affects NodeWorks',
 'service-leak':'Documents confirm NodeWorks service credits',
 'supplier-booking':'Kestrel reserves another equipment lot',
 'grid-payment-delay':'Grid bulletin reports Kestrel payment delay',
 'factory-expansion':'Silicon Vein expands production capacity'
};
const labels:Record<PressAction,string>={disclose:'Publish factual disclosure',audit:'Commission independent assurance',silence:'Decline public response'};
export function PressReputationPanel({state,onAction}:{state:GameState;onAction:(q:number,a:PressAction)=>void}){
 const [choice,setChoice]=useState<PressAction|null>(null);
 const t=state.pressReputation;if(!t)return null;
 const pending=pendingPress(state),selected=choice===null?null:executePress(state,state.quarter,choice);
 return <section className="pop-panel pop-identity" data-testid="regional-herald">
  <span className="pop-eyebrow">{gameText('INDEPENDENT REGIONAL PRESS')}</span><h3>Regional Herald</h3>
  <p>{gameText('Published reports describe observed events. Silence, disclosure and independent assurance affect reputation and future customer negotiations.')}</p>
  <div className="pop-identity-metrics"><div><small>{gameText('NodeWorks public reputation')}</small><strong data-testid="press-reputation">{state.organizations.find(o=>o.id==='nodeworks')?.reputation.toFixed(1)??'—'} / 100</strong></div></div>
  {pending&&<article className="pop-identity-profile" data-testid="press-response">
   <h3>{gameText('Response requested')}</h3><p>{gameText(headlines[pending.kind])} · {formatQuarter(pending.evidenceQuarter)}</p>
   <p>{gameText('Response deadline')}: {formatQuarter(pending.quarter)}</p>
   {(['disclose','audit','silence'] as const).map(action=>{const option=executePress(state,state.quarter,action);return <div className="pop-identity-goal" key={action}><strong>{gameText(labels[action])}</strong><small>{gameText(action==='disclose'?'Acknowledge the documented breach; partly restore trust.':action==='audit'?'Fund an independent assurance review; stronger trust recovery.':'No cost; additional reputational damage.')} · {formatMoney(action==='audit'?AUDIT_COST:0)}</small>{option.ok?<button type="button" className="pop-secondary-button" data-testid={'press-action-'+action} onClick={()=>setChoice(action)}>{gameText('Review transaction')}</button>:<small>{gameText(option.issues[0]?.message??'')}</small>}</div>;})}
   {choice!==null&&selected?.ok&&<div data-testid="press-preview"><strong>{gameText(labels[choice])}</strong><p>{gameText('No response reverses the original service breach or its financial consequences.')}</p><button type="button" className="pop-primary" data-testid="confirm-press-response" onClick={()=>{onAction(state.quarter,choice);setChoice(null);}}>{gameText('Confirm press response')}</button><button type="button" className="pop-secondary-button" onClick={()=>setChoice(null)}>{gameText('Cancel')}</button></div>}
  </article>}
  <h3>{gameText('Published stories')}</h3>
  {t.stories.length===0?<p>{gameText('No verified stories published yet.')}</p>:t.stories.slice(-12).reverse().map(row=><article className="pop-identity-quarter" key={row.quarter} data-testid={'press-story-'+row.quarter}><strong>{gameText(headlines[row.kind])}</strong><small>{formatQuarter(row.quarter)} · {gameText('Reported')}</small>{row.response&&<p>{gameText(labels[row.response.action])} · {formatQuarter(row.response.quarter)}</p>}</article>)}
 </section>;
}
