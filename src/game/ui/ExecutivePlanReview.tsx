import {SceneArt} from '../art/SceneArt';
import './shell/premium-polish.css';
import { ArrowRight, Check, CircleAlert, Clock3, Landmark, ListChecks } from 'lucide-react';
import { gameText } from '../../i18n/game';
import type { ValidationIssue } from '../domain/types';
import { formatMillions, formatQuarter } from './format';

export type ExecutiveView = 'command' | 'corporation' | 'markets' | 'events' | 'strategy' | 'review';
export interface PlanEntry {
  id: string;
  label: string;
  detail: string;
  view: ExecutiveView;
  target?: string;
}

export function ExecutivePlanReview({ quarter, entries, cash, capital, leadership, leadershipLimit, issues, pendingEvents, invalidCreditDraft, closed, onNavigate, onCommit }: {
  quarter: number;
  entries: PlanEntry[];
  cash: number;
  capital: number;
  leadership: number;
  leadershipLimit: number;
  issues: ValidationIssue[];
  pendingEvents: number;
  invalidCreditDraft: boolean;
  closed: boolean;
  onNavigate: (view: ExecutiveView, target?: string) => void;
  onCommit: () => void;
}) {
  const overBudget = capital > cash || leadership > leadershipLimit;
  return <section className="pop-executive-review" aria-label={gameText("Review decisions")}>
    <div className="pop-experience-heading pop-polish-briefing"><SceneArt id="boardroom" priority/><div className="pop-polish-briefing-copy"><span className="pop-eyebrow">{gameText("TURN BRIEFING")}</span><h2>{gameText("Before the world moves")}</h2><p>{formatQuarter(quarter)} · {gameText("Review your orders. Confirmation locks the plan and starts monthly execution.")}</p></div></div>
    <div className="pop-experience-resources">
      <div><Landmark size={18}/><span>{gameText("Investment committed")}</span><strong>{formatMillions(capital)}</strong><small>{gameText("Holding cash")}: {formatMillions(cash)}</small></div>
      <div><ListChecks size={18}/><span>{gameText("Leadership used")}</span><strong>{leadership} / {leadershipLimit}</strong></div>
      <div><Clock3 size={18}/><span>{gameText("Queued decisions")}</span><strong>{entries.length}</strong></div>
    </div>
    <div className="pop-panel pop-plan-orders"><h3>{gameText("Orders for this quarter")}</h3>
      {entries.length === 0 ? <p className="pop-muted">{gameText("No orders selected. The world will still advance and contracts may expire.")}</p> : entries.map((entry) => <button className="pop-plan-order" key={entry.id} type="button" onClick={() => onNavigate(entry.view, entry.target)}><Check size={16}/><span><strong>{gameText(entry.label)}</strong><small>{entry.detail}</small></span><ArrowRight size={15}/></button>)}
    </div>
    {pendingEvents > 0 && <div className="pop-experience-warning"><CircleAlert size={18}/><div><strong>{pendingEvents} · {gameText("Time-limited decisions")}</strong><p>{gameText("Unanswered offers may expire. Unresolved shipments follow their default delay.")}</p><button type="button" className="pop-quiet-button" onClick={() => onNavigate('events')}>{gameText("Open world events")}</button></div></div>}
    {invalidCreditDraft && <div role="alert" className="pop-experience-warning"><CircleAlert size={18}/><div><strong>{gameText("Incomplete credit request")}</strong><p>{gameText("Complete or clear the credit request before advancing.")}</p><button type="button" className="pop-quiet-button" onClick={() => onNavigate('corporation', 'finance')}>{gameText("Financial position")}</button></div></div>}
    {overBudget && <p role="alert" className="pop-experience-warning">{gameText("The plan exceeds available capital or leadership.")}</p>}
    {issues.length > 0 && <div role="alert" className="pop-issues">{issues.map((issue, index) => <p key={index}><strong>{issue.code}</strong> — {gameText(issue.message)}</p>)}</div>}
    <div className="pop-experience-confirm"><button type="button" className="pop-secondary-button" onClick={() => onNavigate('strategy')}>{gameText("Back to planning")}</button><button type="button" className="pop-primary" data-testid="confirm-turn" disabled={closed || overBudget || invalidCreditDraft} onClick={onCommit}>{gameText("Lock plan and begin")} <ArrowRight size={18}/></button></div>
  </section>;
}
