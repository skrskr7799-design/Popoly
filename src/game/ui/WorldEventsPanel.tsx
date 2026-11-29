import {SceneArt} from '../art/SceneArt';
import './world/world-desk.css';
import { gameText } from '../../i18n/game';
import type { GameState } from '../domain/types';
import { EXPEDITE_COST_CENTS, EXPEDITE_LEADERSHIP, pendingSupplyEvents } from '../systems/worldEvents';
import { formatMoney, formatQuarter, formatUnit } from './format';

export function WorldEventsPanel({ state, selected, remainingCash, remainingLeadership, onToggle }: {
  state: GameState;
  selected: string[];
  remainingCash: number;
  remainingLeadership: number;
  onToggle: (orderId: string) => void;
}) {
  const pending = pendingSupplyEvents(state);
  const history = state.equipmentOrders.filter((order) => order.disruption && order.disruption.response !== 'pending')
    .sort((a, b) => b.disruption!.announcedQuarter - a.disruption!.announcedQuarter).slice(0, 8);
  const restricted = state.operatingCompanies.find((company) => company.organizationId === 'nodeworks')?.status === 'administration';
  if (!pending.length && !history.length) return null;
  return <section className="pop-panel pop-contract-panel" id="world-events">
    <div className="pop-section-title"><div><span className="pop-eyebrow">{gameText("SUPPLY NETWORK")}</span><h2>{gameText("World events")}</h2></div><span className="pop-pill">{pending.length} {gameText("pending decisions")}</span></div>
    {pending.map((order) => {
      const checked = selected.includes(order.id);
      return <article className="pop-contract" key={order.id}>
        <div className="pop-world-incident-art"><SceneArt id="event-equipment-shortage"/></div>
        <div className="pop-contract-heading"><div><strong>{gameText("Equipment shipment disrupted")}</strong><small>Silicon Vein · NodeWorks</small></div><span className="pop-pill pop-pill-warn">{gameText("Decision due this quarter")}</span></div>
        <div className="pop-contract-metrics"><span><small>{gameText("Equipment allocation")}</small><strong>{order.quantityMWEquivalent} {formatUnit('MW-eq')}</strong></span><span><small>{gameText("Original arrival")}</small><strong>{formatQuarter(order.deliveryQuarter)}</strong></span><span><small>{gameText("Arrival if waiting")}</small><strong>{formatQuarter(order.deliveryQuarter + 1)}</strong></span></div>
        <p>{gameText("A transport interruption threatens the shipment. Pay for alternative freight or wait one quarter. The reserved manufacturing slot remains intact.")}</p>
        <label className="pop-renewal-enable"><input type="checkbox" checked={checked} disabled={!checked && (restricted || remainingCash < EXPEDITE_COST_CENTS || remainingLeadership < EXPEDITE_LEADERSHIP)} onChange={() => onToggle(order.id)} />{gameText("Secure alternative freight")} · {formatMoney(EXPEDITE_COST_CENTS)} · {EXPEDITE_LEADERSHIP} {gameText("leadership")}</label>
        <p className="pop-muted">{gameText(checked ? "Selected: original delivery schedule retained when the quarter resolves." : "Not selected: shipment and equipment project will be delayed by one quarter.")}</p>
      </article>;
    })}
    {history.length > 0 && <div className="pop-contract-list"><span className="pop-eyebrow">{gameText("RECENT SUPPLY EVENTS")}</span>{history.map((order) => <article className="pop-contract" key={order.id}>
      <div className="pop-contract-heading"><strong>{gameText(order.disruption!.response === 'expedited' ? "Alternative freight secured" : "Shipment delayed")}</strong><span className="pop-pill">{formatQuarter(order.disruption!.announcedQuarter)}</span></div>
      <p>{gameText("Actual arrival schedule")}: {formatQuarter(order.disruption!.arrivalQuarter)} · {gameText(order.status === 'delivered' ? "Delivered" : order.status === 'cancelled' ? "Cancelled" : "Awaiting delivery")}</p>
    </article>)}</div>}
  </section>;
}
