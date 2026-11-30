import {useState} from 'react';
import type {GameState} from '../domain/types';
import {MANDATES,mandateBallot,mandateStatus,proposeMandate,type Mandate} from '../systems/corporateMandates';
import {gameText} from '../../i18n/game';
import {formatPercent,formatQuarter} from './format';
const labels={growth:'Growth mandate',distribution:'Distribution mandate',stability:'Stability mandate'} as const;
const goals={growth:'Fund a capacity, equipment or firm-power initiative within two quarters.',distribution:'Execute an ordinary NodeWorks dividend within two quarters.',stability:'Close both quarters with positive operating contribution and no arrears, payables or breached covenants.'} as const;
const statuses={active:'Mandate active',fulfilled:'Mandate fulfilled',missed:'Mandate missed'} as const;
export function CorporateMandatePanel({state,onExecute}:{state:GameState;onExecute:(q:number,m:Mandate)=>void}){
 const [choice,setChoice]=useState<Mandate>('growth');
 if(state.assemblyVersion!==1)return null;
 const history=state.mandateHistory??[],preview=proposeMandate(state,state.quarter,choice),votes=mandateBallot(state,choice);
 const total=votes.reduce((n,v)=>n+v.votes,0),support=votes.reduce((n,v)=>n+(v.support?v.votes:0),0);
 const name=(id:string)=>state.organizations.find(o=>o.id===id)?.name??id;
 return <section className="pop-identity-profile" data-testid="corporate-mandates">
  <h3>{gameText('Shareholder mandates')}</h3>
  <p>{gameText('One optional strategic mandate per assembly. Ordinary transactions remain separate.')}</p>
  <div className="pop-identity-goals">{MANDATES.map(m=><button type="button" className="pop-secondary-button" key={m} aria-pressed={choice===m} onClick={()=>setChoice(m)}>{gameText(labels[m])}</button>)}</div>
  <p>{gameText(goals[choice])}</p><strong>{gameText('Shareholder vote')} · {formatPercent(total?support/total:0,2)}</strong>
  {votes.map(v=><div className="pop-pulse-row" key={v.ownerId}><span>{name(v.ownerId)} · {v.votes.toLocaleString()}</span><strong>{gameText(v.support?'In favor':'Against')}</strong></div>)}
  {preview.ok?<button className="pop-primary" type="button" data-testid="confirm-mandate" onClick={()=>onExecute(state.quarter,choice)}>{gameText('Adopt mandate')}</button>:<small>{gameText(preview.issues[0]?.message??'')}</small>}
  {history.slice().reverse().map(r=><details className="pop-identity-quarter" key={r.quarter} data-testid={'mandate-'+r.quarter}><summary>{formatQuarter(r.quarter)} · {gameText(labels[r.mandate])} · {gameText(statuses[mandateStatus(state,r)])}</summary><p>{gameText(goals[r.mandate])} · {formatQuarter(r.quarter)} – {formatQuarter(r.quarter+1)}</p>{r.votes.map(v=><small key={v.ownerId}>{name(v.ownerId)} · {v.votes.toLocaleString()} · {gameText(v.support?'In favor':'Against')}</small>)}</details>)}
 </section>;
}
