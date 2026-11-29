import {MarketHistoryChart} from './markets/MarketHistoryChart';
import {useState} from 'react';
import type {GameState} from '../domain/types';
import {ATLAS_ID,MARKET_BLOCK,equityQuote,equityPosition,marketOptions,type MarketAction} from '../systems/capitalMarket';
import {gameText} from '../../i18n/game';
import {formatMoney,formatQuarter,formatUnitPrice} from './format';
export function CapitalMarketPanel({state,onTrade}:{state:GameState;onTrade:(q:number,action:MarketAction)=>void}){
 const [choice,setChoice]=useState<MarketAction|null>(null);
 const market=state.capitalMarket,quote=equityQuote(state);
 if(!market||!quote)return null;
 const position=equityPosition(state,state.holding.organizationId),fund=equityPosition(state,ATLAS_ID);
 const options=marketOptions(state),selected=options.find(o=>o.action===choice);
 const name=(id:string)=>state.organizations.find(o=>o.id===id)?.name??id;
 const label=(a:MarketAction)=>gameText(a==='buy'?'Buy equity block':'Sell equity block');
 return <section className="pop-panel pop-identity" data-testid="capital-market">
  <span className="pop-eyebrow">{gameText('CAPITAL MARKET')}</span><h3>Vela Edge Systems</h3>
  <p>{gameText('Quarterly secondary market quotes. Trades exchange existing voting shares with Atlas; company cash is not transferred.')}</p>
  <div className="pop-identity-metrics">
   <div><small>{gameText('Quote quarter')}</small><strong>{formatQuarter(quote.quarter)}</strong></div>
   <div><small>{gameText('Indicative market capitalization')}</small><strong>{formatMoney(quote.referenceCents*1_000_000)}</strong></div>
   <div><small>{gameText('Reference share price')}</small><strong>{formatUnitPrice(quote.referenceCents)}</strong></div>
   <div><small>{gameText('Bid / ask')}</small><strong>{formatUnitPrice(quote.bidCents)} / {formatUnitPrice(quote.askCents)}</strong></div>
  </div>
  {[[state.holding.organizationId,position],[ATLAS_ID,fund]].map(([id,p])=>{
    const ownerId=id as string,portfolio=p as typeof position;
    return <article className="pop-identity-profile" key={ownerId}><h3>{name(ownerId)}</h3>
    <div className="pop-identity-metrics">
     <div><small>{gameText('Shares held')}</small><strong data-testid={'market-shares-'+ownerId}>{portfolio.shares.toLocaleString('en-GB')}</strong></div>
     <div><small>{gameText('Historical cost basis')}</small><strong>{formatMoney(portfolio.basisCents)}</strong></div>
     <div><small>{gameText('Indicative portfolio value')}</small><strong>{formatMoney(portfolio.markCents)}</strong></div>
     <div><small>{gameText('Realized trading gain/loss')}</small><strong>{formatMoney(portfolio.realizedCents)}</strong></div>
     <div><small>{gameText('Unrealized trading gain/loss')}</small><strong>{formatMoney(portfolio.unrealizedCents)}</strong></div>
     {ownerId===state.holding.organizationId&&<div><small>{gameText('Holding cash')}</small><strong>{formatMoney(state.organizations.find(o=>o.id===ownerId)?.cashCents??0)}</strong></div>}
    </div></article>;
  })}
  <p>{gameText('Portfolio value is not cash. Trading returns exclude dividends, taxes and operating earnings.')}</p>
  {options.map(o=><div className="pop-identity-goal" key={o.action}><strong>{label(o.action)}</strong><small>{MARKET_BLOCK.toLocaleString('en-GB')} {gameText('shares')} · {formatMoney(o.costCents)}</small>{o.available?<button type="button" className="pop-secondary-button" data-testid={'market-action-'+o.action} onClick={()=>setChoice(o.action)}>{gameText('Review transaction')}</button>:<small>{gameText(o.reason)}</small>}</div>)}
  {selected?.available&&<article className="pop-identity-profile" data-testid="market-preview"><h3>{label(selected.action)}</h3><p>{name(selected.action==='buy'?ATLAS_ID:state.holding.organizationId)} → {name(selected.action==='buy'?state.holding.organizationId:ATLAS_ID)} · {MARKET_BLOCK.toLocaleString('en-GB')} {gameText('shares')}</p><strong>{formatMoney(selected.costCents)}</strong><button type="button" className="pop-primary" data-testid="confirm-market-trade" onClick={()=>{onTrade(state.quarter,selected.action);setChoice(null);}}>{gameText('Confirm equity trade')}</button><button type="button" className="pop-secondary-button" onClick={()=>setChoice(null)}>{gameText('Cancel')}</button></article>}
  <h3>{gameText('Equity price history')}</h3>
  <MarketHistoryChart title="Reference share price" points={market.quotes.map(q=>({quarter:q.quarter,value:q.referenceCents}))} format={formatUnitPrice}/>
  {market.quotes.slice(-8).reverse().map(q=><div className="pop-pulse-row" key={q.quarter}><span>{formatQuarter(q.quarter)}</span><strong>{formatUnitPrice(q.referenceCents)}</strong></div>)}
  <h3>{gameText('Equity trade history')}</h3>
  {market.trades.slice().reverse().map(t=><article className="pop-identity-quarter" key={t.quarter+':'+t.marketTrade} data-testid={'market-record-'+t.quarter+'-'+t.marketTrade}><strong>{formatQuarter(t.quarter)} · {name(t.fromId)} → {name(t.toId)}</strong><small>{t.shares.toLocaleString('en-GB')} {gameText('shares')} · {formatMoney(t.costCents)}</small></article>)}
 </section>;
}
