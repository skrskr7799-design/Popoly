import type { GameState, ValidationIssue } from '../domain/types';
import type { DilemmaResponse } from './dilemmas';

export const QUANTA_TERMS = {
  pilot: { quantity: 2, costCents: 30_000_000, riskPercent: 15, recoveryCostCents: 10_000_000 },
  full: { quantity: 6, costCents: 85_000_000, riskPercent: 35, recoveryCostCents: 25_000_000 },
} as const;
export type QuantaMode = keyof typeof QUANTA_TERMS;
export const quantaSalvageCost=(state:GameState,mode:QuantaMode)=>state.decisionBalanceVersion===1?QUANTA_TERMS[mode].recoveryCostCents/2:0;
type QuantaStatus = 'ordered' | 'on-track' | 'rework' | 'salvage' | 'delivered' | 'abandoned' | 'cancelled';
export interface QuantaProject {
  id: string; mode: QuantaMode; startedQuarter: number; deliveryQuarter: number;
  status: QuantaStatus; deliveredMW: number;
}
export interface QuantaOutcome { projectId: string; status: QuantaStatus; deliveredMW: number; deliveryQuarter: number }
const active = (item: QuantaProject) => ['ordered','on-track','rework','salvage'].includes(item.status);
export const hasActiveQuanta = (state: GameState) => (state.quantaProjects ?? []).some(active);
const idFor = (quarter: number) => 'quanta-q' + quarter;
export function quantaMilestoneFailed(seed: number, project: Pick<QuantaProject, 'startedQuarter' | 'mode'>) {
  let hash = (seed ^ Math.imul(project.startedQuarter, 0x9e3779b1) ^ 0x6f2a83d1) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0;
  return ((hash ^ (hash >>> 16)) >>> 0) % 100 < QUANTA_TERMS[project.mode].riskPercent;
}
export function getQuantaRecovery(state: GameState) {
  return (state.quantaProjects ?? []).find((project) => project.status === 'ordered' &&
    project.startedQuarter + 1 === state.quarter && quantaMilestoneFailed(state.seed, project));
}
export function startQuantaProject(state: GameState, mode: QuantaMode): GameState {
  const project: QuantaProject = { id: idFor(state.quarter), mode, startedQuarter: state.quarter,
    deliveryQuarter: state.quarter + 2, status: 'ordered', deliveredMW: 0 };
  return { ...state, quantaProjects: [...(state.quantaProjects ?? []), project] };
}
/** A milestone cannot grant capacity. Only actual delivery commissions equipment.
 * An unaddressed failed milestone defaults to salvage in legacy play and to cost-free abandonment in revised play. */
export function advanceQuantaProjects(candidate: GameState, opening: GameState, response?: DilemmaResponse) {
  if (!candidate.quantaProjects?.length) return { state: candidate, outcomes: [] as QuantaOutcome[] };
  const outcomes: QuantaOutcome[] = [];
  let deliveredMW = 0;
  const own = candidate.operatingCompanies.find((entry) => entry.organizationId === 'nodeworks');
  const projects = candidate.quantaProjects.map((project): QuantaProject => {
    if (!active(project)) return project;
    let next = project;
    if (!own || own.status === 'liquidated') next = { ...project, status: 'cancelled' };
    else if (project.status === 'ordered' && project.startedQuarter + 1 === opening.quarter) {
      if (!quantaMilestoneFailed(opening.seed, project)) next = { ...project, status: 'on-track' };
      else {
        const selected = response?.eventId === 'quanta-recovery:q' + opening.quarter + ':' + project.id ? response.choiceId : opening.decisionBalanceVersion===1?'abandon':'salvage';
        next = selected === 'rework' ? { ...project, status: 'rework', deliveryQuarter: project.deliveryQuarter + 1 } :
          selected === 'abandon' ? { ...project, status: 'abandoned' } : { ...project, status: 'salvage' };
      }
    } else if (project.status !== 'ordered' && project.deliveryQuarter === opening.quarter) {
      const quantity = QUANTA_TERMS[project.mode].quantity * (project.status === 'salvage' ? 0.5 : 1);
      next = { ...project, status: 'delivered', deliveredMW: quantity };
      deliveredMW += quantity;
    }
    if (next !== project) outcomes.push({ projectId: project.id, status: next.status, deliveredMW: next.deliveredMW, deliveryQuarter: next.deliveryQuarter });
    return next;
  });
  return { state: { ...candidate, quantaProjects: projects,
    operatingCompanies: deliveredMW ? candidate.operatingCompanies.map((entry) => entry.organizationId === 'nodeworks' ? {
      ...entry, capacity: { ...entry.capacity, commissionedEquipmentMW: entry.capacity.commissionedEquipmentMW + deliveredMW },
    } : entry) : candidate.operatingCompanies }, outcomes };
}
export function isQuantaProject(value: unknown): value is QuantaProject {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return Object.keys(row).length === 6 && typeof row.id === 'string' && (row.mode === 'pilot' || row.mode === 'full') &&
    Number.isSafeInteger(row.startedQuarter) && Number.isSafeInteger(row.deliveryQuarter) &&
    typeof row.status === 'string' && ['ordered','on-track','rework','salvage','delivered','abandoned','cancelled'].includes(row.status) &&
    typeof row.deliveredMW === 'number' && Number.isFinite(row.deliveredMW);
}
export function validateQuantaProjects(state: GameState): ValidationIssue[] {
  if (state.riskProgramEnabled !== undefined && state.riskProgramEnabled !== true) return [{ code: 'quanta.invalid', message: 'Risk program state is invalid.' }];
  const projects = state.quantaProjects ?? [];
  if (!Array.isArray(projects)) return [{ code: 'quanta.invalid', message: 'Quanta project history is invalid.' }];
  const ids = new Set<string>();
  let activeCount = 0;
  for (const project of projects) {
    if (!isQuantaProject(project)) return [{ code: 'quanta.invalid', message: 'Quanta project history is invalid.' }];
    const terms = QUANTA_TERMS[project.mode];
    const failed = quantaMilestoneFailed(state.seed, project);
    const start = (state.dilemmaHistory ?? []).find((row) => row.family === 'quanta-offer' && row.quarter === project.startedQuarter && row.choiceId === project.mode);
    const recovery = (state.dilemmaHistory ?? []).find((row) => row.family === 'quanta-recovery' && row.targetId === project.id && row.quarter === project.startedQuarter + 1);
    const extraQuarter = recovery?.choiceId === 'rework' ? 1 : 0;
    const expectedDelivered = failed && recovery?.choiceId !== 'rework' ? terms.quantity / 2 : terms.quantity;
    if (!state.riskProgramEnabled || !start || ids.has(project.id) || project.id !== idFor(project.startedQuarter) ||
      project.startedQuarter < 2 || project.startedQuarter >= state.quarter ||
      project.deliveryQuarter !== project.startedQuarter + 2 + extraQuarter ||
      (project.status === 'ordered' && state.quarter !== project.startedQuarter + 1) ||
      (project.status !== 'ordered' && project.status !== 'cancelled' && state.quarter < project.startedQuarter + 2) ||
      (recovery && !failed) ||
      (project.status === 'on-track' && failed) ||
      (project.status === 'rework' && (!failed || recovery?.choiceId !== 'rework')) ||
      (project.status === 'salvage' && (!failed || (recovery ? recovery.choiceId !== 'salvage' : state.decisionBalanceVersion===1))) ||
      (project.status === 'abandoned' && (!failed || (recovery?.choiceId !== 'abandon' && !(state.decisionBalanceVersion===1&&!recovery)))) ||
      (project.status === 'delivered' ? project.deliveredMW !== expectedDelivered || project.deliveryQuarter >= state.quarter || (recovery?.choiceId === 'abandon'||(failed&&state.decisionBalanceVersion===1&&!recovery)) :
        project.deliveredMW !== 0 || (active(project) && project.deliveryQuarter < state.quarter)) ||
      (project.status === 'cancelled' && !state.operatingCompanies.some((entry) => entry.organizationId === 'nodeworks' && entry.status === 'liquidated'))) {
      return [{ code: 'quanta.invalid', message: 'Quanta project history is invalid.' }];
    }
    ids.add(project.id); if (active(project)) activeCount++;
  }
  if (activeCount > 1 || (state.dilemmaHistory ?? []).some((row) => row.family === 'quanta-offer' && (row.choiceId === 'pilot' || row.choiceId === 'full') && !ids.has(idFor(row.quarter)))) return [{ code: 'quanta.invalid', message: 'Quanta project history is invalid.' }];
  return [];
}

/** A fully successful pilot earns one discounted six-MW follow-on order.
 * Derive entitlement from settled delivery and subsequent purchase history,
 * never from a mutable UI flag or a speculative milestone. */
export const QUANTA_OPTION_COST_CENTS=70_000_000;
export const QUANTA_OPTION_QUARTERS=8;
export function quantaFollowOn(state:GameState,quarter=state.quarter){
 if(state.scenarioRulesVersion!==1)return undefined;
 const pilot=(state.quantaProjects??[]).filter(p=>p.mode==='pilot'&&p.status==='delivered'&&p.deliveredMW===QUANTA_TERMS.pilot.quantity&&
 !quantaMilestoneFailed(state.seed,p)&&p.deliveryQuarter<quarter&&quarter<=p.deliveryQuarter+QUANTA_OPTION_QUARTERS&&
 !(state.quantaProjects??[]).some(full=>full.mode==='full'&&full.startedQuarter>p.deliveryQuarter&&full.startedQuarter<quarter))
 .sort((a,b)=>b.deliveryQuarter-a.deliveryQuarter)[0];
 return pilot?{pilotId:pilot.id,expiresQuarter:pilot.deliveryQuarter+QUANTA_OPTION_QUARTERS,costCents:QUANTA_OPTION_COST_CENTS}:undefined;
}
export function quantaPurchaseCost(state:GameState,mode:QuantaMode,quarter=state.quarter){
 return mode==='full'?(quantaFollowOn(state,quarter)?.costCents??QUANTA_TERMS.full.costCents):QUANTA_TERMS.pilot.costCents;
}
