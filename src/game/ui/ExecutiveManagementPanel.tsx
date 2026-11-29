import {NegotiationScene} from './characters/NegotiationScene';
import {SceneArt} from '../art/SceneArt';
import { useState } from 'react';
import type { GameState } from '../domain/types';
import { boardBallot, boardApproved, executiveOptions, OPTION_UNITS, OPTION_NET_SHARES, OPTION_STRIKE_CENTS, OPTION_REFERENCE_CENTS, RETENTION_CENTS, REPLACEMENT_CENTS, type ExecutiveAction } from '../systems/executiveManagement';
import { gameText } from '../../i18n/game';
import { formatMoney, formatQuarter } from './format';
const labels:Record<ExecutiveAction,string>={'retain-cash':'Retain Lena with cash','retain-options':'Retain Lena with options','release-cto':'Accept CTO departure','hire-successor':'Hire technical successor'};
export function ExecutiveManagementPanel({state,onExecute}:{state:GameState;onExecute:(quarter:number,action:ExecutiveAction)=>void}){
  const [choice,setChoice]=useState<ExecutiveAction|null>(null);
  const m=state.executiveManagement;
  if(!m)return null;
  const name=(id:string)=>state.organizations.find(o=>o.id===id)?.name??id;
  const growth=boardBallot(state,'growth'), technical=boardBallot(state,'technical');
  const options=executiveOptions(state), selected=options.find(o=>o.action===choice);
  const pending=m.cto==='lena'&&state.quarter===m.offerQuarter&&!m.history.some(r=>['retain-cash','retain-options','release-cto','offer-expired'].includes(r.action));
  return <section className="pop-panel pop-identity" id="executive-management" data-testid="executive-management">
    <NegotiationScene art="boardroom" kicker={gameText('BOARD & EXECUTIVES')} title={gameText('Board of directors')}/>
    <p>{gameText('Five seats follow the voting ledger. Investment plans and executive compensation require a board majority.')}</p>
    {growth.map(v=><div className="pop-pulse-row" key={v.ownerId}><div><strong>{name(v.ownerId)}</strong><small>{v.seats} {gameText('board seats')}</small></div><span>{gameText(v.support?'Supports growth':'Opposes growth')}</span></div>)}
    <div className="pop-identity-metrics"><div><small>{gameText('Growth mandate')}</small><strong>{gameText(boardApproved(growth)?'Approved':'Rejected')}</strong></div><div><small>{gameText('Technical mandate')}</small><strong>{gameText(boardApproved(technical)?'Approved':'Rejected')}</strong></div></div>
    <article className="pop-identity-profile" data-testid="cto-status">
      {m.cto==='lena'&&pending?<NegotiationScene art="event-executive-poaching" kicker={gameText('Chief technology officer')} title={gameText('Lena Orlova')}/>:<div className={m.cto==='lena'?'pop-negotiation-brief':undefined}>{m.cto==='lena'&&<div className="pop-negotiation-portrait"><SceneArt id="lena-orlova"/></div>}<div><span className="pop-eyebrow">{gameText('Chief technology officer')}</span><h3>{gameText(m.cto==='lena'?'Lena Orlova':m.cto==='vacant'?'CTO position vacant':'Technical successor')}</h3></div></div>}
      {pending?<><strong>{gameText('Competing employment offer')}</strong><p>{gameText('Lena has a competing offer from Kestrel. Decide before this quarter closes. Without a retention agreement she will leave.')}</p></>:m.cto==='vacant'?<p>{gameText('Technical leadership is vacant. Reliability suffered when Lena left; a successor can recover the attributable loss.')}</p>:<p>{gameText('Technical leadership is in place.')}</p>}
      {m.optionVestQuarter!==undefined&&<p>{gameText('Option vesting')}: {formatQuarter(m.optionVestQuarter)} · {OPTION_NET_SHARES.toLocaleString('en-GB')} {gameText('net shares')}</p>}
      {options.filter(o=>pending?o.action!=='hire-successor':m.cto==='vacant'&&o.action==='hire-successor').map(o=><div className="pop-identity-goal" key={o.action}>
        <strong>{gameText(labels[o.action])}</strong>
        <small>{o.action==='retain-cash'?formatMoney(RETENTION_CENTS):o.action==='hire-successor'?formatMoney(REPLACEMENT_CENTS):o.action==='retain-options'?OPTION_UNITS.toLocaleString('en-GB')+' '+gameText('options')+' · '+formatMoney(OPTION_STRIKE_CENTS)+' / '+formatMoney(OPTION_REFERENCE_CENTS):gameText('Reliability loss up to one percentage point')}</small>
        {o.available?<button type="button" className="pop-secondary-button" data-testid={'executive-action-'+o.action} onClick={()=>setChoice(o.action)}>{gameText('Review transaction')}</button>:<small>{gameText(o.reason)}</small>}
      </div>)}
    </article>
    {selected?.available&&selected.record&&<article className="pop-identity-profile" data-testid="executive-preview">
      <h3>{gameText(labels[selected.action])}</h3>
      <p>{gameText('Cash cost')}: {formatMoney(selected.record.costCents)}</p>
      {selected.action==='retain-options'&&<p>{gameText('Cashless exercise after two quarters transfers 50,000 existing Meridian shares. No new shares are issued.')}</p>}
      {selected.record.votes.map(v=><div className="pop-pulse-row" key={v.ownerId}><span>{name(v.ownerId)} · {v.seats}</span><strong>{gameText(v.support?'In favor':'Against')}</strong></div>)}
      <button type="button" className="pop-primary" data-testid="confirm-executive-action" onClick={()=>{onExecute(state.quarter,selected.action);setChoice(null);}}>{gameText('Confirm executive decision')}</button>
      <button type="button" className="pop-secondary-button" onClick={()=>setChoice(null)}>{gameText('Cancel')}</button>
    </article>}
    <h3>{gameText('Management history')}</h3>
    {m.history.slice().reverse().map(row=><article className="pop-identity-quarter" key={row.quarter+':'+row.action}><strong>{formatQuarter(row.quarter)} · {gameText(row.action==='option-vested'?'Options vested':row.action==='offer-expired'?'CTO departed after offer expiry':labels[row.action])}</strong><small>{formatMoney(row.costCents)} · {row.shares.toLocaleString('en-GB')} {gameText('shares')} · {gameText('Reliability change')} {(row.reliabilityDelta*100).toFixed(2)} pp</small></article>)}
  </section>;
}
