import {shipmentInterrupted} from './scenarioVariation';
import type { EquipmentOrderState, GameState, ValidationIssue } from '../domain/types';

export const EXPEDITE_COST_CENTS = 30_000_000;
export const EXPEDITE_LEADERSHIP = 1;

const matchingProject = (state: GameState, order: EquipmentOrderState) =>
  state.projects.find((project) => project.initiativeId === 'secure-equipment-allocation' &&
    project.startedQuarter === order.placedQuarter && project.remainingQuarters === 1);

/** First event family starts after the guided opening. Each eligible shipment
 * has a deterministic one-in-three disruption roll, independent of actor RNG. */
export function announceWorldEvents(state: GameState): GameState {
  if (state.quarter < 9 || state.operatingCompanies.find((c) => c.organizationId === 'nodeworks')?.status === 'liquidated') return state;
  return { ...state, equipmentOrders: state.equipmentOrders.map((order): EquipmentOrderState => {
    if (order.buyerId !== 'nodeworks' || order.status !== 'reserved' || order.disruption ||
        order.deliveryQuarter !== state.quarter || !matchingProject(state, order)) return order;
    let hash = state.seed >>> 0;
    for (const char of order.id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
    if (!shipmentInterrupted(state,order.id,hash)) return order;
    return { ...order, disruption: { announcedQuarter: state.quarter, response: 'pending', arrivalQuarter: state.quarter } };
  }) };
}

export function pendingSupplyEvents(state: GameState): EquipmentOrderState[] {
  return state.equipmentOrders.filter((order) => order.buyerId === 'nodeworks' && order.status === 'reserved' &&
    order.disruption?.response === 'pending' && order.disruption.announcedQuarter === state.quarter);
}

export function validateExpediteCommands(state: GameState, ids: string[]): ValidationIssue[] {
  const pending = new Set(pendingSupplyEvents(state).map((order) => order.id));
  const seen = new Set<string>();
  const issues: ValidationIssue[] = [];
  for (const id of ids) {
    if (seen.has(id) || !pending.has(id)) issues.push({ code: 'event.expedite_invalid', message: 'Supply response is duplicated, stale or unavailable.', entityId: id });
    seen.add(id);
  }
  if (ids.length && state.operatingCompanies.find((company) => company.organizationId === 'nodeworks')?.status === 'administration') {
    issues.push({ code: 'event.administration_restricted', message: 'Emergency investment is suspended during administration.' });
  }
  return issues;
}

export interface SupplyEventOutcome {
  orderId: string;
  response: 'expedited' | 'delayed';
  arrivalQuarter: number;
  costCents: number;
}

export function resolveSupplyEvents(state: GameState, expediteIds: string[]): { state: GameState; outcomes: SupplyEventOutcome[] } {
  const expedite = new Set(expediteIds);
  const outcomes: SupplyEventOutcome[] = [];
  const deferredProjects = new Set<string>();
  const pending = new Set(pendingSupplyEvents(state).map((order) => order.id));
  const equipmentOrders = state.equipmentOrders.map((order): EquipmentOrderState => {
    if (!pending.has(order.id) || !order.disruption) return order;
    const response = expedite.has(order.id) ? 'expedited' : 'delayed';
    const arrivalQuarter = state.quarter + (response === 'delayed' ? 1 : 0);
    if (response === 'delayed') {
      const project = matchingProject(state, order);
      if (project) deferredProjects.add(project.id);
    }
    outcomes.push({ orderId: order.id, response, arrivalQuarter, costCents: response === 'expedited' ? EXPEDITE_COST_CENTS : 0 });
    return { ...order, disruption: { ...order.disruption, response, arrivalQuarter } };
  });
  return { state: { ...state, equipmentOrders,
    projects: state.projects.map((project) => deferredProjects.has(project.id) ? { ...project, remainingQuarters: project.remainingQuarters + 1 } : project) }, outcomes };
}
