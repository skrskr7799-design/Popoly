import {GRID_EXPANSION_COST_CENTS,GRID_EXPANSION_DURATION,GRID_EXPANSION_LIMIT,GRID_EXPANSION_MW,GRID_SPONSOR_MW,GRID_MARKET_MW,GRID_EMERGENCY_MW} from '../systems/gridExpansion';
import {SceneArt} from '../art/SceneArt';
import './world/world-desk.css';
import {useState} from 'react';
import type {GameState} from '../domain/types';
import type {QuarterReport} from '../systems/quarterReport';
import {energyOptions,fixedPowerContract,fixedQuote,FIXED_MW,FIXED_TERM,POWER_BIDS,POWER_COMPANY,type EnergyAction} from '../systems/energyMarket';
import {gameText} from '../../i18n/game';
import {formatMoney,formatQuarter, formatUnit } from './format';
const labels:Record<EnergyAction,string>={'expand-grid':'Co-invest in regional grid expansion','fix-price':'Sign fixed-price supply','bid-low':'Submit low sealed bid','bid-medium':'Submit medium sealed bid','bid-high':'Submit high sealed bid','pass-auction':'Pass on auction'};
export function EnergyMarketPanel({state,report,onAction}:{state:GameState;report:QuarterReport;onAction:(q:number,a:EnergyAction)=>void}){
 const [choice,setChoice]=useState<EnergyAction|null>(null);
 const m=state.energyMarket,market=state.regionalMarkets[0];if(!m||!market)return null;
 const c=fixedPowerContract(state,POWER_COMPANY),a=m.auction,options=energyOptions(state),selected=options.find(o=>o.action===choice);
 const settlement=report.companies.find(x=>x.companyId===POWER_COMPANY)?.operations.fixedEnergySettlement;
 const cost=(action:EnergyAction)=>action==='expand-grid'?GRID_EXPANSION_COST_CENTS:action==='bid-low'?POWER_BIDS[0]:action==='bid-medium'?POWER_BIDS[1]:action==='bid-high'?POWER_BIDS[2]:0;
 return <section className="pop-panel pop-identity" data-testid="energy-market">
 <span className="pop-eyebrow">{gameText('ENERGY MARKET')}</span><h3>Solara Grid</h3>
 <div className="pop-identity-metrics"><div><small>{gameText('Spot energy price')}</small><strong>{formatMoney(market.referenceEnergyPriceCentsPerMWh)} / {formatUnit('MWh')}</strong></div><div><small>{gameText('Available firm power')}</small><strong>{market.immediateFirmPowerHeadroomMW.toFixed(2)} {formatUnit('MW')}</strong></div></div>
 <article className="pop-identity-profile" data-testid="fixed-power-contract"><h3>{gameText('Fixed-price energy supply')}</h3>
 {c?<><strong>{gameText('Active supply agreement')}</strong><div className="pop-identity-metrics"><div><small>{gameText('Fixed energy price')}</small><strong>{formatMoney(c.fixedPriceCents)} / {formatUnit('MWh')}</strong></div><div><small>{gameText('Covered workload')}</small><strong>{FIXED_MW} {formatUnit('MW')}</strong></div><div><small>{gameText('Expires after')}</small><strong>{formatQuarter(c.endQuarter)}</strong></div>{settlement&&<div><small>{gameText('Estimated savings versus spot')}</small><strong>{formatMoney(settlement.savingCents)}</strong></div>}</div></>:<><p>{gameText('Fix the price of actual consumption up to 8 MW for four quarters at a 3% premium to current spot. Excess consumption remains at spot; no minimum purchase.')}</p><strong>{formatMoney(fixedQuote(state))} / {formatUnit('MWh')}</strong></>}
 {!c&&options.filter(o=>o.action==='fix-price').map(o=><div key={o.action}>{o.available?<button type="button" className="pop-secondary-button" data-testid="energy-fix-price" onClick={()=>setChoice(o.action)}>{gameText(labels[o.action])}</button>:<small>{gameText(o.reason)}</small>}</div>)}
 </article>
 {a&&<article className="pop-identity-profile" data-testid="power-auction"><div className="pop-world-incident-art"><SceneArt id="event-power-auction"/></div><h3>{gameText('Sealed firm-power auction')} · 1 {formatUnit('MW')}</h3>
 {a.closedQuarter===undefined?<><p>{gameText('Boreal Infrastructure submits a private funded bid between USD 250k and USD 450k. Highest funded bid wins; ties favor NodeWorks. Losing bids are not charged.')}</p><p>{gameText('Response deadline')}: {formatQuarter(a.openedQuarter)}</p>
 {options.filter(o=>o.action!=='fix-price'&&o.action!=='expand-grid').map(o=><div className="pop-identity-goal" key={o.action}><strong>{gameText(labels[o.action])} · {formatMoney(cost(o.action))}</strong>{o.available?<button type="button" className="pop-secondary-button" data-testid={'energy-'+o.action} onClick={()=>setChoice(o.action)}>{gameText('Review transaction')}</button>:<small>{gameText(o.reason)}</small>}</div>)}</>:<><strong>{gameText(a.winner==='nodeworks'?'NodeWorks won power rights':a.winner==='boreal'?'Boreal won power rights':'Power auction closed without sale')}</strong><p>{gameText('Rival bid')}: {formatMoney(a.rivalBidCents??0)} · {gameText('Cash consideration')}: {formatMoney(a.paidCents??0)}</p></>}
 </article>}
 {state.gridExpansionVersion===1&&<article className="pop-identity-profile" data-testid="grid-expansion"><h3>{gameText('Regional grid co-investment')}</h3>
 <p>{gameText('Finance construction by Solara Grid. After four quarters, 2 MW are assigned to NodeWorks, 1 MW enters shared firm-power headroom and 1 MW enters emergency reserve. No capacity at signing. The contribution is non-refundable.')}</p>
 <div className="pop-identity-metrics"><div><small>{gameText('Cash consideration')}</small><strong>{formatMoney(GRID_EXPANSION_COST_CENTS)}</strong></div><div><small>{gameText('New regional supply')}</small><strong>{GRID_EXPANSION_MW} {formatUnit('MW')}</strong></div><div><small>{gameText('Expansion projects')}</small><strong>{state.gridExpansionProjects?.length??0} / {GRID_EXPANSION_LIMIT}</strong></div></div>
 {(state.gridExpansionProjects??[]).map(p=><div className="pop-pulse-row" key={p.startedQuarter}><span>{formatQuarter(p.startedQuarter)} – {formatQuarter(p.dueQuarter)}</span><strong>{gameText('Grid construction: '+p.status)}</strong></div>)}
 {options.filter(o=>o.action==='expand-grid').map(o=><div key={o.action}>{o.available?<button type="button" className="pop-secondary-button" data-testid="energy-expand-grid" onClick={()=>setChoice(o.action)}>{gameText('Review transaction')}</button>:<small>{gameText(o.reason)}</small>}</div>)}
 </article>}
 {selected?.available&&<article className="pop-identity-profile" data-testid="energy-preview"><h3>{gameText(labels[selected.action])}</h3><p>{selected.action==='fix-price'?formatMoney(fixedQuote(state))+' / '+formatUnit('MWh')+' · '+FIXED_MW+' '+formatUnit('MW')+' · '+FIXED_TERM+' '+gameText('quarters'):selected.action==='expand-grid'?formatMoney(cost(selected.action))+' · '+GRID_EXPANSION_DURATION+' '+gameText('quarters')+' · '+GRID_SPONSOR_MW+' / '+GRID_MARKET_MW+' / '+GRID_EMERGENCY_MW+' '+formatUnit('MW'):formatMoney(cost(selected.action))+' · 1 '+formatUnit('MW')}</p><button type="button" className="pop-primary" data-testid="confirm-energy" onClick={()=>{onAction(state.quarter,selected.action);setChoice(null);}}>{gameText('Confirm energy decision')}</button><button type="button" className="pop-secondary-button" onClick={()=>setChoice(null)}>{gameText('Cancel')}</button></article>}
 <h3>{gameText('Energy agreement history')}</h3>{m.contracts.slice().reverse().map(c=><div className="pop-pulse-row" key={c.startQuarter}><span>{formatQuarter(c.startQuarter)} – {formatQuarter(c.endQuarter)}</span><strong>{formatMoney(c.fixedPriceCents)} / {formatUnit('MWh')}</strong></div>)}
 </section>;
}
