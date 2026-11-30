import type {GameState} from '../domain/types';
import {bankPolicy} from '../systems/bankingMarket';
import {gameText} from '../../i18n/game';
import {formatMoney,formatPercent} from './format';
const stances={expansion:'Expansionary lending',normal:'Normal lending',tight:'Tight lending',restricted:'Restricted lending'} as const;
export function BankingMarketPanel({state}:{state:GameState}){
 if(!state.bankingMarketEnabled)return null;
 return <section className="pop-identity" data-testid="banking-market"><h3>{gameText('Banking market')}</h3>
 <p>{gameText('New credit quotes respond to bank liquidity and distressed loans. Existing contracts retain their agreed terms.')}</p>
 {state.lenders.map(lender=>{
 const p=bankPolicy(state,lender),name=state.organizations.find(o=>o.id===p.lenderId)?.name??p.lenderId;
 return <article className="pop-identity-profile" key={p.lenderId} data-testid={'bank-policy-'+p.lenderId}>
 <h3>{name}</h3><strong>{gameText(stances[p.stance])}</strong>
 <div className="pop-identity-metrics">
 {!state.rivalCreditVersion&&<><div><small>{gameText('Bank cash')}</small><strong>{formatMoney(p.cashCents)}</strong></div>
 <div><small>{gameText('Outstanding loan portfolio')}</small><strong>{formatMoney(p.portfolioPrincipalCents)}</strong></div>
 <div><small>{gameText('Portfolio liquidity ratio')}</small><strong>{formatPercent(p.liquidityRatio,1)}</strong></div>
 <div><small>{gameText('Distressed principal share')}</small><strong>{formatPercent(p.distressedRatio,1)}</strong></div>
 <div><small>{gameText('Internal liquidity reserve')}</small><strong>{formatMoney(p.reserveCents)}</strong></div></>}
 <div><small>{gameText('Indicative new loan limit')}</small><strong>{formatMoney(p.newLendingCapacityCents)}</strong></div>
 <div><small>{gameText('Base quarterly lending rate')}</small><strong>{formatPercent(p.baseQuarterlyInterestRate,2)}</strong></div>
 <div><small>{gameText('Minimum borrower score')}</small><strong>{p.minimumCreditScore}</strong></div>
 </div><small>{gameText('Indicative limits do not reserve funds. Actual offers depend on borrower risk and available cash at settlement.')}</small>
 </article>;})}
 </section>;
}
