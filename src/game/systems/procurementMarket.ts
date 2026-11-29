import { currentResourceQuote, type ResourceQuote } from './resourceEconomy';
import { moneyFromCents } from '../domain/money';
import type { GameState, ProcurementOrder, ValidationIssue } from '../domain/types';

export const PROCUREMENT_LEADERSHIP = 1;
export const PROCUREMENT_SUPPLIERS = [
  { id: 'helix-systems', name: 'Helix Systems', capacity: 6, unitPriceCents: 25_000_000, lead: 1 },
  { id: 'orion-fabrication', name: 'Orion Fabrication', capacity: 8, unitPriceCents: 18_000_000, lead: 2 },
] as const;

export interface ProcurementQuote {
  id: string;
  supplierId: ProcurementOrder['supplierId'];
  supplierName: string;
  offeredQuarter: number;
  deliveryQuarter: number;
  totalStockMW: number;
  externalReservationsMW: number;
  quantityMWEquivalent: number;
  costCents: ProcurementOrder['costCents'];
}

function roll(seed: number, quarter: number, id: string): number {
  let hash = (seed ^ Math.imul(quarter, 0x9e3779b1)) >>> 0;
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  hash ^= hash >>> 16;
  return hash >>> 0;
}

/** Independent supplier lots are published every third sandbox quarter.
 * External reservations model competing buyers, not additional simulated firms.
 * Quotes are all-or-nothing, valid for the issuing quarter, and reproducible
 * from public terms, the campaign seed and time; no reroll on save/reload. */
export function quotesForQuarter(seed: number, quarter: number, resource?: ResourceQuote): ProcurementQuote[] {
  if (quarter < 9 || (quarter - 9) % 3 !== 0) return [];
  return PROCUREMENT_SUPPLIERS.flatMap((supplier): ProcurementQuote[] => {
    const draw = roll(seed, quarter, supplier.id);
    const totalStockMW = Math.max(0,supplier.capacity-(resource?.stockReductionMW??0));
    const externalReservationsMW = Math.min(totalStockMW,(draw % 4) * 2);
    const quantityMWEquivalent = Math.max(0, totalStockMW - externalReservationsMW);
    if (!quantityMWEquivalent) return [];
    const basePrice = Math.round(supplier.unitPriceCents * (100 + ((draw >>> 8) % 11) - 5) / 100);
    const unitPrice = Math.round(basePrice*(resource?.unitPriceIndexBps??10000)/10000);
    return [{
      id: `${supplier.id}-tender-q${quarter}`, supplierId: supplier.id, supplierName: supplier.name,
      offeredQuarter: quarter, deliveryQuarter: quarter + supplier.lead,
      totalStockMW, externalReservationsMW, quantityMWEquivalent,
      costCents: moneyFromCents(unitPrice * quantityMWEquivalent),
    }];
  });
}

export function getProcurementQuotes(state: GameState): ProcurementQuote[] {
  const company = state.operatingCompanies.find((item) => item.organizationId === 'nodeworks');
  if (!company || company.status === 'administration' || company.status === 'liquidated' ||
      (state.procurementOrders ?? []).some((item) => item.status === 'ordered' || item.acceptedQuarter === state.quarter)) return [];
  return quotesForQuarter(state.seed, state.quarter, currentResourceQuote(state));
}

export function validateProcurementCommand(state: GameState, quoteId: string | undefined): ValidationIssue[] {
  if (quoteId === undefined || getProcurementQuotes(state).some((quote) => quote.id === quoteId)) return [];
  return [{ code: 'procurement.quote_invalid', message: 'Procurement quote is expired, unavailable or restricted.', entityId: quoteId }];
}

export interface ProcurementOutcome {
  orderId: string;
  supplierId: ProcurementOrder['supplierId'];
  kind: 'ordered' | 'delivered';
  quantityMWEquivalent: number;
  deliveryQuarter: number;
  costCents: number;
}

export function resolveProcurement(state: GameState, quoteId: string | undefined): { state: GameState; outcomes: ProcurementOutcome[] } {
  const quote = getProcurementQuotes(state).find((item) => item.id === quoteId);
  const outcomes: ProcurementOutcome[] = [];
  let delivered = 0;
  const orders = (state.procurementOrders ?? []).map((order): ProcurementOrder => {
    if (order.status !== 'ordered' || order.deliveryQuarter > state.quarter) return order;
    delivered += order.quantityMWEquivalent;
    outcomes.push({ orderId: order.id, supplierId: order.supplierId, kind: 'delivered',
      quantityMWEquivalent: order.quantityMWEquivalent, deliveryQuarter: order.deliveryQuarter, costCents: 0 });
    return { ...order, status: 'delivered' };
  });
  if (quote) {
    orders.push({ id: quote.id, supplierId: quote.supplierId, buyerId: 'nodeworks',
      quantityMWEquivalent: quote.quantityMWEquivalent, costCents: quote.costCents,
      acceptedQuarter: state.quarter, deliveryQuarter: quote.deliveryQuarter, status: 'ordered' });
    outcomes.push({ orderId: quote.id, supplierId: quote.supplierId, kind: 'ordered',
      quantityMWEquivalent: quote.quantityMWEquivalent, deliveryQuarter: quote.deliveryQuarter, costCents: quote.costCents });
  }
  if (!outcomes.length) return { state, outcomes };
  return { state: { ...state, procurementOrders: orders,
    operatingCompanies: state.operatingCompanies.map((company) => company.organizationId === 'nodeworks'
      ? { ...company, capacity: { ...company.capacity, commissionedEquipmentMW: company.capacity.commissionedEquipmentMW + delivered } }
      : company) }, outcomes };
}
