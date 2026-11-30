import {CorporateMandatePanel} from './CorporateMandatePanel';
import type {Mandate} from '../systems/corporateMandates';
import {assemblyRestricted} from '../systems/shareholderAssembly';
import {SceneArt} from '../art/SceneArt';
import './world/world-desk.css';
import './corporation/ownership-register.css';
import { activistPosition, HALDEN_ID } from '../systems/activistInvestors';
import { useState } from 'react';
import type { GameState } from '../domain/types';
import { corporateOptions, hasVotingControl, type CorporateAction } from '../systems/corporateOwnership';
import { gameText } from '../../i18n/game';
import { formatMoney, formatPercent, formatQuarter } from './format';

const labels: Record<CorporateAction,string> = {
  'buy-founders':'Buy founder shares',
  'buy-fund':'Buy infrastructure fund shares',
  'sell-fund':'Sell shares to infrastructure fund',
  'buy-halden':'Acquire Halden shares at premium',
  'subscribe-equity':'Subscribe to new equity',
  'distribute-dividend':'Approve dividend distribution',
};
export function CorporateOwnershipPanel({state,onExecute,onMandate}:{state:GameState;onExecute:(quarter:number,action:CorporateAction)=>void;onMandate:(q:number,m:Mandate)=>void}) {
  const [choice,setChoice]=useState<CorporateAction|null>(null);
  const own=state.operatingCompanies.find(c=>c.organizationId==='nodeworks');
  if(!own)return null;
  const position=activistPosition(state);
  const options=corporateOptions(state).filter(o=>o.action!=='buy-halden'||position.shares>0);
  const selected=options.find(o=>o.action===choice);
  const owners=state.ownership.filter(s=>s.companyId===own.organizationId&&s.shares>0);
  const name=(id:string)=>state.organizations.find(o=>o.id===id)?.name??id;
  return <section className="pop-panel pop-identity pop-ownership-register" id="corporate-ownership" data-testid="corporate-ownership">
    <span className="pop-eyebrow">{gameText('OWNERSHIP & GOVERNANCE')}</span>
    <h3>{gameText('Shareholder register')}</h3>
    <p>{gameText(hasVotingControl(state)?'Meridian retains voting control.':'Meridian no longer has voting control.')}</p>
    <div className="pop-ownership-bar" role="img" aria-label={gameText('Shareholder register')+': '+owners.map(s=>name(s.ownerId)+' '+formatPercent(s.shares/own.issuedShares,2)).join('; ')}>
      {owners.map((s,i)=><div key={s.ownerId} style={{width:s.shares/own.issuedShares*100+'%',background:s.ownerId===state.holding.organizationId?'#C5A36B':['#49B9AA','#657fac','#8f7baa','#9aa6b4'][i%4]}}/>)}
    </div>
    {owners.map((s,i)=><article className="pop-pulse-row pop-owner-row" key={s.ownerId}><div><strong><i style={{background:s.ownerId===state.holding.organizationId?'#C5A36B':['#49B9AA','#657fac','#8f7baa','#9aa6b4'][i%4]}}/>{name(s.ownerId)}</strong><small>{s.shares.toLocaleString()} {gameText('shares')}</small></div><div><small>{gameText('Equity stake')}</small><strong>{formatPercent(s.shares/own.issuedShares,2)}</strong></div><div><small>{gameText('Voting rights')}</small><strong>{formatPercent(s.votingShares/own.issuedShares,2)}</strong></div></article>)}
    {state.organizations.some(o=>o.id===HALDEN_ID)&&<article className="pop-identity-profile" data-testid="activist-pressure">
      <div className="pop-world-incident-art"><SceneArt id="event-activist-investor"/></div>
      <span className="pop-eyebrow">HALDEN CAPITAL</span>
      <h3>{gameText(position.active&&!position.satisfied?'Activist shareholder pressure':position.satisfied?'Shareholder cooperation':'Minority position')}</h3>
      <div className="pop-identity-metrics"><div><small>{gameText('Voting rights')}</small><strong>{formatPercent(position.fraction,2)}</strong></div><div><small>{gameText('Publicly stated priority')}</small><strong>{gameText(position.demand==='distribution'?'Cash distributions':position.demand==='cooperation'?'Conditional growth support':'Monitor investment')}</strong></div></div>
      <p>{gameText(position.demand==='distribution'?'Halden opposes directed equity issuance without a recent distribution. You can retain capital, approve a safe dividend, or acquire its shares at a premium.':position.satisfied?'Recent cash distributions may win support for equity issuance. Halden pauses further purchases while a distribution remains recent.':'Halden holds a small position and may accumulate more shares.')}</p>
      {(state.activistHistory??[]).slice().reverse().map(p=><div className="pop-pulse-row" key={p.quarter}><div><strong>{formatQuarter(p.quarter)} · {gameText('Halden purchased shares')}</strong><small>{name(p.sellerId)} · {p.shares.toLocaleString()} {gameText('shares')}</small></div><strong>{formatMoney(p.costCents)}</strong></div>)}
    </article>}
    <h3>{gameText('Corporate resolutions')}</h3>
    {state.assemblyVersion===1&&<p data-testid="shareholder-assembly">{gameText('Shareholder assembly')} · {formatQuarter(state.quarter+Number(assemblyRestricted(state)))}</p>}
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
    <CorporateMandatePanel state={state} onExecute={onMandate}/>
    <h3>{gameText('Capital transaction history')}</h3>
    {(state.corporateHistory??[]).slice().reverse().map(row=><article className="pop-identity-quarter" key={row.quarter} data-testid={'corporate-record-'+row.quarter}><strong>{formatQuarter(row.quarter)} · {gameText(labels[row.action])}</strong>
      {row.transfers.map(t=><p key={t.fromId+':'+t.toId}>{name(t.fromId)} → {name(t.toId)} · {formatMoney(t.cents)}</p>)}
    </article>)}
    {!state.corporateHistory?.length&&<p>{gameText('No corporate transactions yet.')}</p>}
  </section>;
}
