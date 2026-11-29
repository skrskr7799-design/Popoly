import {MarketHistoryChart} from './markets/MarketHistoryChart';
import {useState} from 'react';
import type {GameState} from '../domain/types';
import {currentResourceQuote,investFactory,FACTORY_COST,FACTORY_ADDED_MW,FACTORY_TERM} from '../systems/resourceEconomy';
import {gameText} from '../../i18n/game';
import {formatMoney,formatPercent,formatQuarter, formatUnit } from './format';
export function ResourceEconomyPanel({state,onInvest}:{state:GameState;onInvest:(q:number)=>void}){
 const [confirm,setConfirm]=useState(false);
 const resource=state.resourceEconomy,quote=currentResourceQuote(state);
 if(!resource||!quote)return null;
 const investment=resource.investment,option=investFactory(state,state.quarter),region=state.regionalMarkets[0];
 return <section className="pop-panel pop-identity" data-testid="resource-economy">
  <span className="pop-eyebrow">{gameText('RESOURCE ECONOMY')}</span><h3>{gameText('Upstream supply chain')}</h3>
  <p>{gameText('Material availability and regional energy prices determine new alternative equipment quotes. Existing orders keep their agreed prices and delivery dates.')}</p>
  <div className="pop-identity-metrics">
   <div><small>{gameText('Material cost index')}</small><strong>{formatPercent(quote.materialIndexBps/10000,1)}</strong></div>
   <div><small>{gameText('Equipment quote price index')}</small><strong>{formatPercent(quote.unitPriceIndexBps/10000,1)}</strong></div>
   <div><small>{gameText('Supplier stock reduction')}</small><strong>{quote.stockReductionMW} {formatUnit('MW-eq')}</strong></div>
   <div><small>{gameText('Reference energy input price')}</small><strong>{formatMoney(quote.energyPriceCents)} / {formatUnit('MWh')}</strong></div>
   <div><small>{gameText('Silicon Vein factory delivery pool')}</small><strong data-testid="resource-factory-pool">{region?.equipmentDeliveryPoolMWEquivalentPerQuarter??0} {formatUnit('MW-eq')}</strong></div>
   <div><small>{gameText('Quote quarter')}</small><strong>{formatQuarter(quote.quarter)}</strong></div>
  </div>
  <article className="pop-identity-profile"><h3>Silicon Vein · {gameText('Supplier capacity expansion')}</h3>
   <p>{gameText('Fund a shared factory expansion. Additional delivery slots are available to competing buyers too; no equipment is granted directly.')}</p>
   {investment?<><strong data-testid="factory-investment-status">{gameText(investment.completedQuarter===undefined?'Factory expansion under construction':'Factory expansion completed')}</strong><p>{formatMoney(investment.costCents)} · {formatQuarter(investment.dueQuarter)} · +{FACTORY_ADDED_MW} {formatUnit('MW-eq')}</p></>:<>
     <p>{formatMoney(FACTORY_COST)} · +{FACTORY_ADDED_MW} {formatUnit('MW-eq')} · {FACTORY_TERM} {gameText('quarters')}</p>
     {option.ok?<button type="button" className="pop-secondary-button" data-testid="review-factory-investment" onClick={()=>setConfirm(true)}>{gameText('Review transaction')}</button>:<small>{gameText(option.issues[0]?.message??'')}</small>}
     {confirm&&option.ok&&<div data-testid="factory-investment-preview"><p>{gameText('The holding company pays Silicon Vein immediately. No ownership, dividend or preferential allocation rights are acquired.')}</p><button type="button" className="pop-primary" data-testid="confirm-factory-investment" onClick={()=>{onInvest(state.quarter);setConfirm(false);}}>{gameText('Confirm factory investment')}</button><button type="button" className="pop-secondary-button" onClick={()=>setConfirm(false)}>{gameText('Cancel')}</button></div>}
   </>}
  </article>
  <h3>{gameText('Resource price history')}</h3>
  <MarketHistoryChart title="Equipment quote price index" points={resource.quotes.map(q=>({quarter:q.quarter,value:q.unitPriceIndexBps}))} format={v=>formatPercent(v/10000,1)}/>
  {resource.quotes.slice(-8).reverse().map(q=><div className="pop-pulse-row" key={q.quarter}><span>{formatQuarter(q.quarter)}</span><strong>{formatPercent(q.unitPriceIndexBps/10000,1)} · {q.stockReductionMW} {formatUnit('MW-eq')}</strong></div>)}
 </section>;
}
