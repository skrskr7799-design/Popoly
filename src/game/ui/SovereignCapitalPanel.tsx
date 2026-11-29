import {NegotiationScene} from './characters/NegotiationScene';
import {useState} from 'react';
import type {GameState} from '../domain/types';
import {executeSovereign,sovereignDistributionRestricted,AURELIA_TERMS,AURELIA_ID,type SovereignAction} from '../systems/sovereignCapital';
import {gameText} from '../../i18n/game';
import {formatMoney,formatQuarter,formatPercent} from './format';
const labels:Record<SovereignAction,string>={minority:'Minority investment',strategic:'Strategic investment',decline:'Preserve independence'};
export function SovereignCapitalPanel({state,onAction}:{state:GameState;onAction:(q:number,a:SovereignAction)=>void}){
 const [choice,setChoice]=useState<SovereignAction|null>(null);
 const t=state.sovereignCapital,d=t?.decision,c=state.operatingCompanies.find(c=>c.organizationId==='nodeworks');
 if(!t||!c)return null;
 const votes=state.ownership.find(o=>o.ownerId===state.holding.organizationId&&o.companyId==='nodeworks')?.votingShares??0;
 const fundShares=state.ownership.find(o=>o.ownerId===AURELIA_ID&&o.companyId==='nodeworks')?.shares??0;
 const selected=choice&&executeSovereign(state,state.quarter,choice);
 return <section className="pop-panel pop-identity" data-testid="sovereign-capital">
  <NegotiationScene art={d?'boardroom':'event-sovereign-capital'} kicker={gameText('SOVEREIGN CAPITAL')} title="Aurelia Sovereign Investment Fund" context={!d?gameText('Selene Ardent'):undefined}/>
  <p>{gameText('Sovereign capital buys newly issued voting shares. The operating company receives the funds; existing owners are diluted.')}</p>
  <div className="pop-pulse-row"><span>{gameText('Holding voting share')}</span><strong>{formatPercent(votes/c.issuedShares)}</strong></div>
  <div className="pop-pulse-row"><span>{gameText('Aurelia ownership')}</span><strong>{formatPercent(fundShares/c.issuedShares)}</strong></div>
  {d?<article className="pop-identity-profile"><strong>{gameText(labels[d.action])}</strong><p>{formatQuarter(d.quarter)} · {formatMoney(d.costCents)}</p>{sovereignDistributionRestricted(state)&&<p>{gameText('The sovereign strategic agreement temporarily prohibits NodeWorks dividends.')} · {formatQuarter(d.quarter+AURELIA_TERMS.strategic.term-1)}</p>}{t.completedQuarter!==undefined&&<p>{gameText('Strategic conditions ended; ownership remains.')}</p>}</article>: (['minority','strategic','decline'] as const).map(a=>{const option=executeSovereign(state,state.quarter,a),terms=a==='decline'?undefined:AURELIA_TERMS[a];return <article className="pop-identity-goal" key={a}><strong>{gameText(labels[a])}</strong>{terms&&<><small>{formatMoney(terms.cents)} · {terms.shares.toLocaleString('en-US')} {gameText('shares')}</small><small>{gameText('Holding voting share after issue')}: {formatPercent(votes/(c.issuedShares+terms.shares))} · {gameText('Required reliability')}: {formatPercent(terms.reliability)} · {terms.term} {gameText('quarters')}</small>{a==='strategic'&&<small>{gameText('The sovereign strategic agreement temporarily prohibits NodeWorks dividends.')}</small>}</>}{option.ok?<button type="button" className="pop-secondary-button" data-testid={'sovereign-action-'+a} onClick={()=>setChoice(a)}>{gameText('Review transaction')}</button>:<small>{gameText(option.issues[0]?.message??'')}</small>}</article>;})}
  {choice&&selected?.ok&&<article className="pop-identity-profile"><strong>{gameText(labels[choice])}</strong><p>{gameText('Equity ownership survives the end of strategic conditions. No guaranteed government orders or political favors.')}</p><button type="button" className="pop-primary" onClick={()=>{onAction(state.quarter,choice);setChoice(null);}}>{gameText('Confirm sovereign decision')}</button><button type="button" className="pop-secondary-button" onClick={()=>setChoice(null)}>{gameText('Cancel')}</button></article>}
  {t.observations.map(o=><article className="pop-identity-quarter" key={o.quarter}><strong>{formatQuarter(o.quarter)} · {gameText(o.kept?'Strategic condition fulfilled':'Strategic condition breached')}</strong><small>{formatPercent(o.reliability)}</small></article>)}
 </section>;
}
