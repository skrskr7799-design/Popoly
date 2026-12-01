import {useState} from 'react';
import {SceneArt} from '../art/SceneArt';
import './world/world-desk.css';
import {NegotiationScene} from './characters/NegotiationScene';
import {dilemmaArt} from './characters/characterArt';
import { exclusiveTerms, exclusiveOfferFor, exclusiveRound } from '../systems/exclusiveNegotiation';
import { getInitiativeDefinition } from '../scenario/initiatives';
import { QUANTA_TERMS, quantaFollowOn, quantaPurchaseCost } from '../systems/quantaForge';
import { gameText } from '../../i18n/game';
import type { GameState } from '../domain/types';
import { pulseCommands, pulseDilemma, type QuarterPulse } from '../campaign/quarterPulse';
import { validateCommands } from '../engine/advanceQuarter';
import { EXPEDITE_COST_CENTS } from '../systems/worldEvents';
import { dilemmaChoiceTotal, dilemmaDescription } from '../systems/dilemmas';
import { decisionPreview } from '../systems/dilemmaPreview';
import {storyThreads} from '../systems/storyThreads';
import { inspectionContext } from '../systems/inspectionContext';
import { DecisionPreview } from './DecisionPreview';
import { formatMoney, formatQuarter, formatMW, formatEquipment, formatTerm, formatUnit, formatPP } from './format';

export function DilemmaPanel({ state, pulse, onChoose }: {
  state: GameState; pulse: QuarterPulse; onChoose: (eventId: string, choiceId: string) => void;
}) {
  const event = pulseDilemma(state, pulse);
  if (!event || pulse.month === 1) return null;
  const locked = pulse.dilemmaResponse;
  const inspection=event.family==='grid-inspection'?inspectionContext(state):undefined;
  const round = exclusiveRound(event.family);
  const offer = round ? exclusiveOfferFor(state, round) : undefined;
  return <section className="pop-panel pop-dilemma" data-testid="monthly-dilemma" data-family={event.family}>
    <NegotiationScene art={dilemmaArt[event.family]} kicker={gameText('WORLD DILEMMA')} title={gameText(event.title)} description={gameText(event.description)} context={formatQuarter(state.quarter)}/>
    {inspection && <div className="pop-character-signal" data-testid="inspection-conditions">
      <strong>{gameText('Inspector Ramos')} · {gameText(inspection.standing==='established'?'Established compliance record':inspection.standing==='strained'?'Strained compliance record':'No prior compliance record')}</strong>
      <span>{gameText(inspection.severe?'Severe incident':'Moderate incident')} · {gameText('Actual repair duration')}: {inspection.incidentWeeks} {gameText('weeks')}</span>
      <small>{gameText('Corrective work completed')}: {inspection.repaired} · {gameText('Previous deferrals')}: {inspection.deferred}{inspection.unresolved!==undefined&&<> · {gameText('Unresolved compliance setbacks')}: {inspection.unresolved}</>} · {gameText('Reliability loss if deferred')}: {formatPP(inspection.penaltyBps/100)}{inspection.durationQuarters>1&&<> · {formatTerm(inspection.durationQuarters)}</>}</small>
    </div>}
    {event.family === 'project-milestone' && <p>{gameText(getInitiativeDefinition(state.projects.find((project) => project.id === event.targetId)?.initiativeId ?? '')?.name ?? event.targetId)}</p>}
    {(event.family === 'sla-premium' || event.family === 'sla-bargain') && <p className="pop-muted">{event.targetId}</p>}
    {offer && round && <div className="pop-character-signal" data-testid="exclusive-binding-terms"><strong>{gameText('Negotiation round')} {round} / 3 · {gameText('Daniel Crow')}</strong><span>{gameText('Binding price')}: {formatMoney(offer.priceCents)} / {formatUnit('MW-quarter')} · {gameText('Standard price')}: {formatMoney(offer.basePriceCents)}</span>{offer.baselineMW!==undefined&&<small>{gameText('Standard-rate volume threshold')}: {formatMW(offer.baselineMW,2)} · {gameText('Discount applies only above this threshold')}</small>}<small>{gameText('Priority volume')}: {formatMW(exclusiveTerms(state,offer.packageId).priorityMW)} · {gameText('New term')}: {formatTerm(exclusiveTerms(state,offer.packageId).term)} · {gameText('Expires after')}: {formatQuarter(state.quarter)}</small></div>}
    <div className="pop-dilemma-choices">
      {event.choices.map((choice) => {
        const response = { eventId: event.id, choiceId: choice.id };
        const selected = locked?.choiceId === choice.id;
        const budget = dilemmaChoiceTotal(choice);
        const preview = decisionPreview(state,event,choice.id,pulse.plan.workloadDecisions?.find(w=>w.companyId==='nodeworks')?.desiredWorkloadMW);
        const available = !validateCommands(state, pulseCommands({ ...pulse, dilemmaResponse: response }, state)).length;
        return <article className={'pop-dilemma-choice' + (selected ? ' is-selected' : '')} key={choice.id}>
          <strong>{gameText(choice.label)}</strong><p>{gameText(choice.detail)}</p>
          <small>{formatMoney(budget.capital)} · {budget.leadership} {gameText('leadership')}{choice.id === event.defaultChoice ? ' · ' + gameText('Default response') : ''}</small>
          {preview && <DecisionPreview preview={preview}/>}
          {selected ? <p role="status">{gameText('Response locked')}</p> : !locked && pulse.month === 2 && <button type="button" className="pop-secondary-button" data-testid={'dilemma-choice-' + choice.id} disabled={!available} onClick={() => onChoose(event.id, choice.id)}>{gameText(available ? 'Choose response' : 'Unavailable under current plan')}</button>}
        </article>;
      })}
    </div>
    {!locked && pulse.month === 2 && <p className="pop-muted">{gameText('If you continue without choosing, the default response is locked. Effects settle at quarter close.')}</p>}
  </section>;
}

export function EventChronicle({ state }: { state: GameState }) {
  const [filter,setFilter]=useState<'all'|'dilemma'|'supply'>("all");
  const entries = [
    ...(state.dilemmaHistory ?? []).map((entry) => {
      const copy = dilemmaDescription(entry);
      return { category: 'dilemma' as const, art:dilemmaArt[entry.family], id: entry.eventId, quarter: entry.quarter, title: copy.title, detail: gameText(copy.label) + ' · ' + gameText(copy.detail) + (entry.outage ? ' · ' + gameText('Actual repair duration') + ': ' + entry.outage.weeks + ' ' + gameText('weeks') : '') + (entry.exclusiveDecision ? ' · ' + gameText('Negotiation result: ' + entry.exclusiveDecision.outcome) + ' · ' + formatMoney(entry.exclusiveDecision.priceCents) + ' / ' + formatUnit('MW-quarter') : '') + (entry.exclusiveDecision?.redirectedMW!==undefined ? ' · ' + gameText('Flexible workload transferred to Kestrel') + ': ' + formatMW(entry.exclusiveDecision.redirectedMW,2) : ''), cost: entry.costCents };
    }),
    ...state.equipmentOrders.filter((order) => order.disruption && order.disruption.response !== 'pending').map((order) => ({
      category:'supply' as const, art:'event-equipment-shortage' as const, id: 'supply:' + order.id, quarter: order.disruption!.announcedQuarter,
      title: order.disruption!.response === 'expedited' ? 'Alternative freight secured' : 'Shipment delayed',
      detail: gameText('Actual arrival schedule') + ': ' + formatQuarter(order.disruption!.arrivalQuarter),
      cost: order.disruption!.response === 'expedited' ? EXPEDITE_COST_CENTS : 0,
    })),
    ...(state.procurementOrders ?? []).map((order) => ({
      category:'supply' as const, art:'industrial-complex' as const, id: 'procurement:' + order.id, quarter: order.acceptedQuarter, title: 'Alternative equipment ordered',
      detail: (state.organizations.find(o=>o.id===order.supplierId)?.name??order.supplierId) + ' · ' + formatEquipment(order.quantityMWEquivalent) + ' · ' + gameText(order.status === 'delivered' ? 'Delivered' : order.status === 'cancelled' ? 'Cancelled' : 'Awaiting delivery'),
      cost: order.costCents,
    })),
  ].sort((a, b) => b.quarter - a.quarter || a.id.localeCompare(b.id));
  const visible=entries.filter(e=>filter==="all"||e.category===filter);
  const threads=storyThreads(state);
  return <section className="pop-panel pop-dilemma pop-world-chronicle" id="event-chronicle">
    <span className="pop-eyebrow">{gameText('CAMPAIGN HISTORY')}</span><h3>{gameText('Event chronicle')}</h3>
    {state.narrativeVersion===1&&<details data-testid="story-threads"><summary>{gameText('Linked event stories')}</summary>
      {threads.map(thread=><article className="pop-identity-quarter" key={thread.id} data-testid="story-thread" data-root={thread.id}>
        <strong>{gameText(dilemmaDescription(thread.events[0]!).title)} · {formatQuarter(thread.events[0]!.quarter)}</strong>
        {thread.events.map(row=>{const copy=dilemmaDescription(row),observation=thread.observations.find(o=>o.eventId===row.eventId);return <div className="pop-pulse-row" key={row.eventId} data-testid="story-step" data-event={row.eventId} data-parent={row.parentEventId}><div><small>{formatQuarter(row.quarter)}</small><strong>{gameText(copy.title)} · {gameText(copy.label)}</strong>
          {row.outage&&<small>{gameText('Actual repair duration')}: {row.outage.weeks} {gameText('weeks')}</small>}
          {row.exclusiveDecision&&<small>{gameText('Negotiation result: '+row.exclusiveDecision.outcome)} · {formatMoney(row.exclusiveDecision.priceCents)}</small>}
          {observation&&<small>{gameText('Recorded quarter results')}: {formatMW(observation.deliveredMW)} · {gameText('Service credits')}: {formatMoney(observation.serviceCreditCents)}</small>}</div><small>{formatMoney(row.costCents)}</small></div>;})}
        {thread.offer&&<p>{gameText('Pending binding counteroffer')} · {formatQuarter(thread.offer.quarter)}</p>}
        {thread.project&&<p>{gameText('Quanta status: '+thread.project.status)} · {gameText('Delivery')}: {formatQuarter(thread.project.deliveryQuarter)} · {gameText('Commissioned equipment')}: {formatEquipment(thread.project.deliveredMW)}</p>}
        {thread.order&&<p>{gameText(thread.order.status==='delivered'?'Delivered':thread.order.status==='cancelled'?'Cancelled':'Awaiting delivery')} · {formatEquipment(thread.order.quantityMWEquivalent)} · {formatQuarter(thread.order.disruption?.arrivalQuarter??thread.order.deliveryQuarter)}</p>}
      </article>)}
      {!threads.length&&<p>{gameText('No linked event stories yet.')}</p>}
    </details>}
    <div className="pop-world-filters" role="group" aria-label={gameText("Chronicle filter")}>{(["all","dilemma","supply"] as const).map(f=><button type="button" key={f} aria-pressed={filter===f} data-testid={"chronicle-filter-"+f} onClick={()=>setFilter(f)}>{gameText(f==="all"?"All records":f==="dilemma"?"Resolved dilemmas":"Supply records")}</button>)}</div>
    {visible.length ? visible.map((entry) => <article className="pop-world-record" key={entry.id}><div className="pop-world-record-art"><SceneArt id={entry.art} sizes="120px"/></div><div><small>{formatQuarter(entry.quarter)}</small><strong>{gameText(entry.title)}</strong><p>{entry.detail}</p></div><small>{formatMoney(entry.cost)}</small></article>) : <p>{gameText(entries.length?'No records match this filter.':'No resolved events yet.')}</p>}
  </section>;
}

export function QuantaProjectsPanel({ state }: { state: GameState }) {
  const projects = state.quantaProjects ?? [];
  const option=quantaFollowOn(state);
  if (!projects.length) return null;
  return <section className="pop-panel pop-dilemma" id="quanta-projects">
    <span className="pop-eyebrow">QUANTA FORGE</span><h3>{gameText('Technology project portfolio')}</h3>
    {option&&<div className="pop-character-signal" data-testid="quanta-follow-on"><strong>{gameText('Pilot supply option available')}</strong><span>{formatMoney(option.costCents)} · {formatEquipment(QUANTA_TERMS.full.quantity)}</span><small>{gameText('Expires after')}: {formatQuarter(option.expiresQuarter)} · {gameText('Requires a new Quanta offer')}</small></div>}
    {projects.slice().reverse().map((project) => <article className="pop-pulse-row" key={project.id}>
      <div><strong>{gameText(project.mode === 'pilot' ? 'Fund a pilot lot' : 'Fund the full lot')}</strong>
      <p>{gameText('Ordered equipment')}: {formatEquipment(QUANTA_TERMS[project.mode].quantity)} · {formatMoney(quantaPurchaseCost(state,project.mode,project.startedQuarter))}</p>
      <small>{gameText('Milestone')}: {formatQuarter(project.startedQuarter + 1)} · {gameText('Delivery')}: {formatQuarter(project.deliveryQuarter)}</small></div>
      <div><strong>{gameText('Quanta status: ' + project.status)}</strong><small>{gameText('Commissioned equipment')}: {formatEquipment(project.deliveredMW)}</small></div>
    </article>)}
  </section>;
}

export function ExclusiveAgreementPanel({ state }: { state: GameState }) {
  const agreement = state.exclusiveAgreement;
  const offer = state.exclusiveOffer;
  if (!agreement && !offer) return null;
  const terms = exclusiveTerms(state,(agreement ?? offer)!.packageId);
  return <section className="pop-panel pop-dilemma" data-testid="exclusive-commercial-status" id="exclusive-commercial-status">
    <NegotiationScene art="negotiations" kicker="ASTERION AI" title={gameText(agreement ? 'Active preferential agreement' : 'Pending binding counteroffer')}/>
    <div className="pop-contract-metrics">
      <span><small>{gameText('Binding price')}</small><strong>{formatMoney((agreement ?? offer)!.priceCents)}</strong></span>
      <span><small>{gameText('Standard price')}</small><strong>{formatMoney((agreement ?? offer)!.basePriceCents)}</strong></span>
      <span><small>{gameText('Priority volume')}</small><strong>{formatMW(terms.priorityMW)}</strong></span>
      <span><small>{gameText('Expires after')}</small><strong>{formatQuarter(agreement?.endQuarter ?? offer!.quarter)}</strong></span>
    </div>
    {(agreement??offer)?.baselineMW!==undefined&&<p>{gameText('Standard-rate volume threshold')}: {formatMW((agreement??offer)!.baselineMW!,2)} · {gameText('Discount applies only above this threshold')}</p>}
    <p>{gameText(agreement ? 'Existing commitments are preserved. Incremental demand receives priority within available capacity; flexible pricing is locked until expiry.' : 'Open the monthly dilemma to accept or revise the binding counteroffer. No agreement is effective yet.')}</p>
  </section>;
}
