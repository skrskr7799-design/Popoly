import type { GameState, StrategicProjectState, ValidationIssue } from '../domain/types';
import type { DilemmaResponse } from './dilemmas';
import { getInitiativeDefinition } from '../scenario/initiatives';

export const PROJECT_RISK_TERMS: Readonly<Record<string, { probability: number; mitigationCents: number }>> = {
  'capacity-expansion-phase-i': { probability: 25, mitigationCents: 35_000_000 },
  'negotiate-firm-power': { probability: 20, mitigationCents: 12_000_000 },
  'resilience-security-program': { probability: 15, mitigationCents: 18_000_000 },
};
export type ProjectRiskStatus = 'pending' | 'on-track' | 'mitigated' | 'delayed' | 'reduced' | 'cancelled';
export interface ProjectRisk { status: ProjectRiskStatus; assessedQuarter?: number }
export interface ProjectRiskOutcome { projectId: string; status: ProjectRiskStatus; quarter: number }
export function riskTerms(id: string) { return PROJECT_RISK_TERMS[id]; }
export function projectMilestoneFailed(seed: number, project: Pick<StrategicProjectState,'id'|'initiativeId'>) {
  const terms = riskTerms(project.initiativeId);
  if (!terms) return false;
  let hash = (seed ^ 0x72b3c991) >>> 0;
  for (const char of project.id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0;
  return ((hash ^ (hash >>> 16)) >>> 0) % 100 < terms.probability;
}
export function dueRiskProject(state: GameState) {
  return state.projects.find((project) => project.risk?.status === 'pending' &&
    project.startedQuarter + 1 === state.quarter && projectMilestoneFailed(state.seed, project));
}
/** The failed checkpoint is evaluated exactly once. When another urgent event
 * occupies the dilemma window, the conservative default is a one-quarter delay. */
export function assessProjectRisks(state: GameState, response?: DilemmaResponse) {
  const outcomes: ProjectRiskOutcome[] = [];
  const projects = state.projects.map((project): StrategicProjectState => {
    if (project.risk?.status !== 'pending' || project.startedQuarter + 1 !== state.quarter) return project;
    const failed = projectMilestoneFailed(state.seed, project);
    const choice = response?.eventId === 'project-milestone:q' + state.quarter + ':' + project.id ? response.choiceId : 'delay';
    const status: ProjectRiskStatus = !failed ? 'on-track' : choice === 'mitigate' ? 'mitigated' : choice === 'reduce' ? 'reduced' : 'delayed';
    outcomes.push({ projectId: project.id, status, quarter: state.quarter });
    return { ...project, remainingQuarters: project.remainingQuarters + (status === 'delayed' ? 1 : 0),
      risk: { status, assessedQuarter: state.quarter } };
  });
  return { state: { ...state, projects }, outcomes };
}
export function projectEffectFactor(project: StrategicProjectState) {
  return project.risk?.status === 'reduced' ? 0.5 : project.risk?.status === 'cancelled' ? 0 : 1;
}
export function isProjectRisk(value: unknown): value is ProjectRisk {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string,unknown>;
  return Object.keys(row).every((key) => ['status','assessedQuarter'].includes(key)) &&
    typeof row.status === 'string' && ['pending','on-track','mitigated','delayed','reduced','cancelled'].includes(row.status) &&
    (row.assessedQuarter === undefined || (Number.isSafeInteger(row.assessedQuarter) && Number(row.assessedQuarter) > 0));
}
export function validateProjectRisks(state: GameState): ValidationIssue[] {
  const invalid = (id?: string): ValidationIssue[] => [{ code:'project.risk_invalid', message:'Infrastructure project risk history is invalid.', ...(id ? { entityId:id } : {}) }];
  if (state.extendedRiskEnabled !== undefined && state.extendedRiskEnabled !== true) return invalid();
  for (const project of state.projects) {
    if (project.risk === undefined) continue;
    const risk = project.risk, def = getInitiativeDefinition(project.initiativeId);
    if (!state.extendedRiskEnabled || !isProjectRisk(risk) || !def || !riskTerms(project.initiativeId) ||
      project.id !== project.initiativeId + '-q' + project.startedQuarter) return invalid(project.id);
    if (risk.status === 'cancelled') {
      if (project.remainingQuarters !== 0 || !state.operatingCompanies.some((entry) => entry.organizationId === 'nodeworks' && entry.status === 'liquidated')) return invalid(project.id);
      continue;
    }
    if (risk.status === 'pending') {
      if (risk.assessedQuarter !== undefined || state.quarter !== project.startedQuarter + 1 || project.remainingQuarters !== def.durationQuarters) return invalid(project.id);
      continue;
    }
    const failed = projectMilestoneFailed(state.seed, project);
    const response = (state.dilemmaHistory ?? []).find((row) => row.family === 'project-milestone' && row.targetId === project.id);
    const expected = !failed ? 'on-track' : response?.choiceId === 'mitigate' ? 'mitigated' : response?.choiceId === 'reduce' ? 'reduced' : 'delayed';
    if (risk.assessedQuarter !== project.startedQuarter + 1 || risk.assessedQuarter >= state.quarter || risk.status !== expected ||
      (!failed && response) || project.remainingQuarters !== Math.max(0, def.durationQuarters + (risk.status === 'delayed' ? 1 : 0) - (state.quarter - project.startedQuarter - 1))) return invalid(project.id);
  }
  return [];
}
