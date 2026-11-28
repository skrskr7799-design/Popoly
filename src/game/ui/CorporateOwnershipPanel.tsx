import { useState } from 'react';
import type { GameState } from '../domain/types';
import { corporateOptions, hasVotingControl, type CorporateAction } from '../systems/corporateOwnership';
import { gameText } from '../../i18n/game';
import { formatMoney, formatPercent, formatQuarter } from './format';

const labels: Record<CorporateAction,string> = {
  'buy-founders':'Buy founder shares',
  'buy-fund':'Buy infrastructure fund shares',
  'sell-fund':'Sell shares to infrastructure fund',
  'subscribe-equity':'Subscribe to new equity',
  'distribute-dividend':'Approve dividend distribution',
};
export function CorporateOwnershipPanel({state,onExecute}:{state:GameState;onExecute:(quarter:number,action:CorporateAction)=>void}) {
  const [choice,setChoice]=useState<CorporateAction|null>(null);
  const own=state.operatingCompanies.find(c=>c.organizationId==='nodeworks');
  if(!own)return null;
  const options=corporateOptions(state);
  const selected=options.find(o=>o.action===choice);
  const owners=state.ownership.filter(s=>s.companyId===own.organizationId&&s.shares>0);
  const name=(id:string)=>state.organizations.find(o=>o.id===id)?.name??id;
  return <section className="pop-panel pop-identity" id="corporate-ownership" data-testid="corporate-ownership">
    <span className="pop-eyebrow">{gameText('OWNERSHIP & GOVERNANCE')}</span>
    <h3>{gameText('Shareholder register')}</h3>
    <p>{gameText(hasVotingControl(state)?'Meridian retains voting control.':'Meridian no longer has voting control.')}</p>
    <div className="pop-ownership-bar" aria-label={gameText('Shareholder register')}>
      {owners.map((s,i)=><div key={s.ownerId} style={{width:s.shares/own.issuedShares*100+'%',background:['#79b7a7','#657fac','#a99570','#8f7baa'][i%4]}}/>)}
    </div>
    {owners.map(s=><article className="pop-pulse-row" key={s.ownerId}><div><strong>{name(s.ownerId)}</strong><small>{s.shares.toLocaleString()} {gameText('shares')} · {gameText('Voting rights')} {formatPercent(s.votingShares/own.issuedShares,2)}</small></div><strong>{formatPercent(s.shares/own.issuedShares,2)}</strong></article>)}
    <h3>{gameText('Corporate resolutions')}</h3>
    <p>{gameText('One corporate transaction per quarter, settled before operations. Review the exact cash transfers before confirming.')}</p>
    <div className="pop-identity-goals">
      {options.map(o=><div className="pop-identity-goal" key={o.action}><strong>{gameText(labels[o.action])}</strong>
        {o.available?<button type="button" className="pop-secondary-button" data-testid={'corporate-action-'+o.action} onClick={()=>setChoice(o.action)}>{gameText('Review transaction')}</button>:<small>{gameText(o.reason)}</small>}
      </div>)}
    </div>
    {selected?.available&&selected.record&&<article className="pop-identity-profile" data-testid="corporate-preview">
      <h3>{gameText(labels[selected.action])}</h3>
      {selected.record.shares>0&&<p>{selected.record.shares.toLocaleString()} {gameText('shares')}</p>}
      {selected.record.transfers.map(t=><div className="pop-pulse-row" key={t.fromId+':'+t.toId}><span>{name(t.fromId)} → {name(t.toId)}</span><strong>{formatMoney(t.cents)}</strong></div>)}
      {selected.record.votes.length>0&&<><h4>{gameText('Shareholder vote')}</h4>{selected.record.votes.map(v=><div className="pop-pulse-row" key={v.ownerId}><span>{name(v.ownerId)} · {v.votes.toLocaleString()}</span><strong>{gameText(v.support?'In favor':'Against')}</strong></div>)}</>}
      <button type="button" className="pop-primary" data-testid="confirm-corporate-action" onClick={()=>{onExecute(state.quarter,selected.action);setChoice(null);}}>{gameText('Confirm corporate transaction')}</button>
      <button type="button" className="pop-secondary-button" onClick={()=>setChoice(null)}>{gameText('Cancel')}</button>
    </article>}
    <h3>{gameText('Capital transaction history')}</h3>
    {(state.corporateHistory??[]).slice().reverse().map(row=><article className="pop-identity-quarter" key={row.quarter} data-testid={'corporate-record-'+row.quarter}><strong>{formatQuarter(row.quarter)} · {gameText(labels[row.action])}</strong>
      {row.transfers.map(t=><p key={t.fromId+':'+t.toId}>{name(t.fromId)} → {name(t.toId)} · {formatMoney(t.cents)}</p>)}
    </article>)}
    {!state.corporateHistory?.length&&<p>{gameText('No corporate transactions yet.')}</p>}
  </section>;
}
