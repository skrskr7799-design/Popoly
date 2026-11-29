import { gameText } from '../../i18n/game';
import type { GameState } from '../domain/types';
import { getProcurementQuotes, PROCUREMENT_LEADERSHIP, PROCUREMENT_SUPPLIERS } from '../systems/procurementMarket';
import { formatMoney, formatQuarter, formatUnit } from './format';

export function ProcurementMarketPanel({ state, selected, availableCash, availableLeadership, onSelect }: {
  state: GameState;
  selected: string | null;
  availableCash: number;
  availableLeadership: number;
  onSelect: (id: string | null) => void;
}) {
  const quotes = getProcurementQuotes(state);
  const orders = state.procurementOrders ?? [];
  if (state.quarter < 9 && orders.length === 0) return null;
  const selectedQuote = quotes.find((quote) => quote.id === selected);
  const cash = availableCash + (selectedQuote?.costCents ?? 0);
  const leadership = availableLeadership + (selectedQuote ? PROCUREMENT_LEADERSHIP : 0);
  return <section className="pop-panel pop-contract-panel" id="procurement-market">
    <div className="pop-section-title"><div><span className="pop-eyebrow">{gameText("ALTERNATIVE SUPPLY")}</span><h2>{gameText("Equipment procurement market")}</h2></div></div>
    <p>{gameText("Choose at most one complete supplier lot. Quotes expire at quarter end; other buyers reserve part of each supplier's stock.")}</p>
    {!quotes.length && <p className="pop-muted">{gameText(orders.some((order) => order.status === 'ordered') ? "An alternative equipment order is already in progress." : "No eligible procurement quotes this quarter.")}</p>}
    <div className="pop-contract-list">{quotes.map((quote) => {
      const checked = selected === quote.id;
      const disabled = !checked && (cash < quote.costCents || leadership < PROCUREMENT_LEADERSHIP);
      return <article className="pop-contract" key={quote.id}>
        <div className="pop-contract-heading"><strong>{quote.supplierName}</strong><span className="pop-pill">{gameText("Offer expires this quarter")}</span></div>
        <div className="pop-contract-metrics">
          <span><small>{gameText("Available equipment")}</small><strong>{quote.quantityMWEquivalent} {formatUnit('MW-eq')}</strong></span>
          <span><small>{gameText("Reserved by other buyers")}</small><strong>{quote.externalReservationsMW} / {quote.totalStockMW} {formatUnit('MW-eq')}</strong></span>
          <span><small>{gameText("Price per MW-eq")}</small><strong>{formatMoney(quote.costCents / quote.quantityMWEquivalent)}</strong></span>
          <span><small>{gameText("Total purchase price")}</small><strong>{formatMoney(quote.costCents)}</strong></span>
          <span><small>{gameText("Delivery")}</small><strong>{formatQuarter(quote.deliveryQuarter)}</strong></span>
        </div>
        <label className="pop-renewal-enable"><input type="checkbox" checked={checked} disabled={disabled} onChange={() => onSelect(checked ? null : quote.id)} />{gameText("Select supplier offer")} · {PROCUREMENT_LEADERSHIP} {gameText("leadership")}</label>
        <p className="pop-muted">{gameText("Paid on commitment; commissioned equipment increases only on delivery. Other capacity limits still apply.")}</p>
      </article>;
    })}</div>
    {orders.length > 0 && <div className="pop-contract-list"><span className="pop-eyebrow">{gameText("PROCUREMENT HISTORY")}</span>{[...orders].reverse().slice(0, 10).map((order) => <article className="pop-contract" key={order.id}>
      <div className="pop-contract-heading"><strong>{PROCUREMENT_SUPPLIERS.find((supplier) => supplier.id === order.supplierId)?.name ?? order.supplierId}</strong><span className="pop-pill">{gameText(order.status === 'ordered' ? "Awaiting delivery" : order.status === 'delivered' ? "Delivered" : "Cancelled")}</span></div>
      <p>{order.quantityMWEquivalent} {formatUnit('MW-eq')} · {formatMoney(order.costCents)} · {formatQuarter(order.deliveryQuarter)}</p>
    </article>)}</div>}
  </section>;
}
