import {SceneArt} from '../art/SceneArt';
import './world/world-desk.css';
import {useState} from 'react';
import type {GameState} from '../domain/types';
import {AUCTION_MW,SHOCK_BPS,integrationBid,executeIntegrationAuction,type IntegrationAction} from '../systems/economicIntegration';
import {gameText} from '../../i18n/game';
import {formatMoney,formatQuarter, formatUnit } from './format';
const labels:Record<IntegrationAction,string>={low:'Submit low sealed bid',medium:'Submit medium sealed bid',high:'Submit high sealed bid',pass:'Pass on auction'};
export function EconomicIntegrationPanel({state,onAction}:{state:GameState;onAction:(q:number,a:IntegrationAction)=>void}){
 const [choice,setChoice]=useState<IntegrationAction|null>(null);
 const t=state.economicIntegration;if(!t)return null;
 const a=t.auction,selected=choice!==null?executeIntegrationAuction(state,state.quarter,choice):null;
 return <section className="pop-panel pop-identity" data-testid="economic-integration">
 <span className="pop-eyebrow">{gameText('ECONOMIC INTEGRATION')}</span><h3>{gameText('Energy and technology shock')}</h3>
 <article className="pop-identity-profile"><div className="pop-world-incident-art"><SceneArt id={t.shock.restoredQuarter===undefined?'event-energy-shock':'energy-infrastructure'}/></div><strong>{gameText(t.shock.restoredQuarter===undefined?'Energy shock active':'Energy shock ended')}</strong>
 <p>+{(SHOCK_BPS-10000)/100}% · {formatQuarter(t.shock.startQuarter)} – {formatQuarter(t.shock.endQuarter)}</p>
 <p>{gameText('Higher spot prices increase operating costs and new equipment quote prices; fixed supply agreements keep their terms.')}</p>
 {t.obsolescence&&<div className="pop-identity-metrics"><div><small>{gameText('Compute fleet realizable value before shift')}</small><strong>{formatMoney(t.obsolescence.beforeCents)}</strong></div><div><small>{gameText('Compute fleet realizable value after shift')}</small><strong>{formatMoney(t.obsolescence.afterCents)}</strong></div></div>}
 </article>
 {a&&<article className="pop-identity-profile" data-testid="kestrel-power-auction"><h3>Solara Grid · {gameText('Sealed firm-power auction')} · {AUCTION_MW} {formatUnit('MW')}</h3>
 {a.closedQuarter===undefined?<><p>{gameText('Kestrel submits a private funded bid between USD 500k and USD 900k. Winning buys grid rights, not commissioned equipment. Losing bids are not charged.')}</p><p>{gameText('Response deadline')}: {formatQuarter(a.openedQuarter)}</p>
 {(['low','medium','high','pass'] as const).map(action=>{const o=executeIntegrationAuction(state,state.quarter,action);return <div className="pop-identity-goal" key={action}><strong>{gameText(labels[action])} · {formatMoney(integrationBid(action))}</strong>{o.ok?<button type="button" className="pop-secondary-button" data-testid={'kestrel-bid-'+action} onClick={()=>setChoice(action)}>{gameText('Review transaction')}</button>:<small>{gameText(o.issues[0]?.message??'')}</small>}</div>;})}
 {choice!==null&&selected?.ok&&<div data-testid="kestrel-auction-preview"><strong>{gameText(labels[choice])} · {formatMoney(integrationBid(choice))}</strong><button type="button" className="pop-primary" data-testid="confirm-kestrel-bid" onClick={()=>{onAction(state.quarter,choice);setChoice(null);}}>{gameText('Confirm energy decision')}</button><button type="button" className="pop-secondary-button" onClick={()=>setChoice(null)}>{gameText('Cancel')}</button></div>}</>:<><strong>{gameText(a.winner==='nodeworks'?'NodeWorks won power rights':a.winner==='kestrel'?'Kestrel won power rights':'Power auction closed without sale')}</strong><p>{!state.rivalCreditVersion&&<>{gameText('Rival bid')}: {formatMoney(a.rivalBidCents??0)} · </>}{gameText('Cash consideration')}: {formatMoney(a.paidCents??0)}</p></>}
 </article>}
 </section>;
}
