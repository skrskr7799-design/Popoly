import {SceneArt} from '../art/SceneArt';
import './world/world-desk.css';
import { ArrowRight, Check, Clock3, LockKeyhole, RadioTower, Zap } from 'lucide-react';
import { gameText } from '../../i18n/game';
import type { GameState, ValidationIssue } from '../domain/types';
import { DilemmaPanel, QuantaProjectsPanel } from './DilemmaPanel';
import { pulseBudget, pulseCommands, pulseDilemma, pulseEmergencyOptions, type QuarterPulse } from '../campaign/quarterPulse';
import { getInitiativeDefinition } from '../scenario/initiatives';
import { formatMoney, formatQuarter, formatRemaining, formatMW } from './format';

export function QuarterPulsePanel({ state, pulse, issues, onEmergency, onDilemma, onNext, onSkip }: {
  state: GameState;
  pulse: QuarterPulse;
  issues: ValidationIssue[];
  onEmergency: (id: string) => void;
  onDilemma: (eventId: string, choiceId: string) => void;
  onNext: () => void;
  onSkip: () => void;
}) {
  const budget = pulseBudget(state, pulse);
  const commands = pulseCommands(pulse, state);
  const options = pulseEmergencyOptions(state, pulse);
  const canSkip = pulse.month !== 3 && (!pulseDilemma(state, pulse) || Boolean(pulse.dilemmaResponse)) && (pulse.emergencyChoice !== null || !options.some((entry) => entry.available));
  const selectedEmergency = options.find((entry) => entry.id === pulse.emergencyChoice);
  const activeProjects = state.projects.filter((entry) => entry.remainingQuarters > 0);
  const pendingCount = (commands.contractRenewals?.length ?? 0) + (commands.acceptLoanOffers?.length ?? 0) +
    (commands.requestCredit?.length ?? 0) + (commands.turnaroundActions?.length ?? 0) +
    (commands.expediteEquipmentOrderIds?.length ?? 0) + (commands.acceptProcurementQuoteId ? 1 : 0);
  const titles = ['Execution briefing', 'Emergency window', 'Quarter close'];
  return <section className="pop-executive-review pop-monthly-pulse" aria-label={gameText('Monthly execution')}>
    <div className="pop-experience-heading pop-world-phase"><SceneArt id={pulse.month===1?"strategic-center":pulse.month===2?"intelligence-center":"boardroom"}/><div className="pop-world-phase-copy"><span className="pop-eyebrow">{gameText('MONTHLY EXECUTION')} · {formatQuarter(pulse.quarter)}</span><h2>{gameText(titles[pulse.month - 1]!)}</h2><p><LockKeyhole size={14}/> {gameText('Orders are locked. Cash and operating results settle once at quarter close.')}</p></div></div>
    <div className="pop-pulse-timeline pop-world-timeline" data-testid="pulse-month" data-month={pulse.month}>
      {[1,2,3].map((month) => <div key={month} aria-current={month===pulse.month?"step":undefined} className={month === pulse.month ? 'is-current' : month < pulse.month ? 'is-complete' : ''}><span>{month < pulse.month ? <Check size={16}/> : String(month).padStart(2,'0')}</span><strong>{gameText('Month')} {month}</strong><small>{gameText(titles[month - 1]!)}</small></div>)}
    </div>
    <div className="pop-experience-resources">
      <div><LockKeyhole size={18}/><span>{gameText('Reserved capital')}</span><strong>{formatMoney(budget.capital, true)}</strong></div>
      <div><Zap size={18}/><span>{gameText('Leadership used')}</span><strong>{budget.leadership} / {state.holding.leadershipCapacityPerQuarter}</strong></div>
      <div><Clock3 size={18}/><span>{gameText('Quarter status')}</span><strong>{pulse.month} / 3</strong></div>
    </div>
    <section className="pop-panel pop-pulse-projects"><h3>{gameText('Locked directives and project milestones')}</h3>
      {(commands.workloadDecisions??[]).map(w=><div className="pop-pulse-row" data-testid="locked-workload" key={w.companyId}><span>{gameText('Operating workload target')}</span><strong>{formatMW(w.desiredWorkloadMW,2)}</strong></div>)}
      {(commands.launchInitiatives ?? []).map((id) => <div className="pop-pulse-row" key={id}><span>{gameText(getInitiativeDefinition(id)?.name ?? id)}</span><small>{gameText('Scheduled for quarter settlement')}</small></div>)}
      {activeProjects.map((project) => <div className="pop-pulse-row" key={project.id}><span>{gameText(getInitiativeDefinition(project.initiativeId)?.name ?? project.initiativeId)}</span><small>{formatRemaining(project.remainingQuarters)} · {gameText('Opening schedule')}{project.risk && <> · {gameText('Project risk: ' + project.risk.status)}</>}</small></div>)}
      {pendingCount > 0 && <p>{pendingCount} · {gameText('Other locked directives')}</p>}
      {!activeProjects.length && !(commands.launchInitiatives ?? []).length && !pendingCount && !commands.workloadDecisions?.length && <p className="pop-muted">{gameText('No discretionary orders. Routine operations continue.')}</p>}
      <p className="pop-muted">{gameText('Milestones show the opening schedule, not guaranteed completion or actual monthly production.')}</p>
    </section>
    {pulse.month === 1 && <section className="pop-panel pop-pulse-projects"><h3>{gameText('Opening signals')}</h3><p>{gameText('Review the execution schedule. An emergency decision can be added next month if resources permit.')}</p></section>}
    <QuantaProjectsPanel state={state}/>
    <DilemmaPanel state={state} pulse={pulse} onChoose={onDilemma}/>
    {pulse.month === 2 && <section className="pop-panel pop-pulse-projects"><h3><RadioTower size={17}/> {gameText('Emergency decisions')}</h3>
      {selectedEmergency ? <p role="status">{gameText('Emergency order locked')}: {gameText(selectedEmergency.label)} · {formatMoney(selectedEmergency.costCents)}</p> : options.length ? options.map((option) => <div className="pop-pulse-row" key={option.id}><div><strong>{gameText(option.label)}</strong><small>{formatMoney(option.costCents)} · {option.leadership} {gameText('leadership')} · {gameText('Settles at quarter close')}</small></div><button type="button" className="pop-secondary-button" data-testid={`emergency-${option.id}`} disabled={!option.available} onClick={() => onEmergency(option.id)}>{gameText(option.available ? 'Authorize emergency order' : 'Insufficient resources')}</button></div>) : <p>{gameText('No emergency orders are available this month.')}</p>}
      {!selectedEmergency && <p className="pop-muted">{gameText('Continue without authorizing an emergency order if you prefer to preserve resources.')}</p>}
    </section>}
    {pulse.month === 3 && <section className="pop-panel pop-pulse-projects"><h3>{gameText('Ready for settlement')}</h3><p>{gameText('Close the quarter to resolve all locked directives and autonomous actors, then review actual results.')}</p></section>}
    {issues.length > 0 && <div role="alert" className="pop-issues">{issues.map((issue, i) => <p key={i}>{issue.code} — {gameText(issue.message)}</p>)}</div>}
    <div className="pop-experience-confirm">{canSkip && <button type="button" className="pop-secondary-button" data-testid="skip-quiet-months" onClick={onSkip}>{gameText('Skip quiet months')}</button>}<button type="button" className="pop-primary" data-testid="advance-month" onClick={onNext}>{gameText(pulse.month === 3 ? 'Close quarter' : 'Next month')} <ArrowRight size={17}/></button></div>
  </section>;
}
