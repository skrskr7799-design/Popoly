import { useState } from 'react';
import type { GameState } from '../domain/types';
import { AMBITIONS, AMBITION_COPY, campaignAchievements, campaignGoals, exportCampaignChronicle, measureCampaign, openingProfile, type Ambition, type CampaignGoal, type CampaignMetrics } from '../campaign/identity';
import { acquisitionEntryQuarter,acquisitionReadiness } from '../systems/acquisitions';
import { STATE_START } from '../systems/stateContracts';
import { AURELIA_START } from '../systems/sovereignCapital';
import { gameText } from '../../i18n/game';
import { formatMillions, formatPercent, formatQuarter, formatMW } from './format';
import { Check, Download, Flag, Trophy } from 'lucide-react';
import { dilemmaDescription } from '../systems/dilemmas';
import { getInitiativeDefinition } from '../scenario/initiatives';

export function AmbitionSelector({ value, onChange }: { value: Ambition; onChange: (value: Ambition) => void }) {
  return <fieldset className="pop-ambition-selector"><legend>{gameText('Choose your corporate ambition')}</legend>
    {AMBITIONS.map((id) => <button type="button" key={id} data-testid={'ambition-' + id} aria-pressed={id === value} onClick={() => onChange(id)}>
      <strong>{gameText(AMBITION_COPY[id].name)}</strong><small>{gameText(AMBITION_COPY[id].description)}</small>
    </button>)}
    <p>{gameText('Ambitions set goals, not economic bonuses. You remain free to change your strategy.')}</p>
  </fieldset>;
}
function goalValue(goal: CampaignGoal, value: number) {
  return goal.unit === 'USD cents' ? formatMillions(value) : goal.unit === 'count' ? gameText(value >= 1 ? 'Met' : 'Not met') :
    value.toFixed(goal.unit === '%' ? 2 : 1) + (goal.unit === '%' ? '%' : ' MW');
}
function Goals({ goals }: { goals: CampaignGoal[] }) {
  return <div className="pop-identity-goals">{goals.map((goal) => <div key={goal.id} className="pop-identity-goal">
    <span>{gameText(goal.label)}{goal.met && <Check size={14} aria-label={gameText('Met')}/>}</span>
    <strong>{goalValue(goal,goal.value)} <small>/ {goalValue(goal,goal.target)}</small></strong>
    <div className="pop-progress"><i style={{ width: Math.max(0,Math.min(100,goal.target ? goal.value / goal.target * 100 : 100)) + '%' }}/></div>
  </div>)}</div>;
}
function ProfileMetrics({ metrics }: { metrics: CampaignMetrics }) {
  return <div className="pop-identity-metrics">
    <div><small>{gameText('Financial health')}</small><strong>{gameText(metrics.status !== 'operating' || metrics.arrearsCents || metrics.payablesCents || metrics.covenantBreaches ? 'Under pressure' : 'No outstanding distress signals')}</strong><span>{gameText('Debt')}: {formatMillions(metrics.debtCents)}</span></div>
    <div><small>{gameText('Market position')}</small><strong>{formatMW(metrics.effectiveMW,2)}</strong><span>{gameText('Effective capacity')}</span></div>
    <div><small>{gameText('Reputation')}</small><strong>{metrics.reputation.toFixed(0)} / 100</strong></div>
    <div><small>{gameText('Corporate control')}</small><strong>{formatPercent(metrics.votingShare,1)}</strong></div>
    <div><small>{gameText('Operational resilience')}</small><strong>{formatPercent(metrics.reliability,2)}</strong></div>
  </div>;
}
function Progression({state}:{state:GameState}){
 const ready=acquisitionReadiness(state);
 const entries=[
  ['Mergers & acquisitions',state.acquisitionMarket?.introducedQuarter,acquisitionEntryQuarter(state),'First three quarters: gain 1 MW of effective capacity or record three healthy quarters for entry one quarter earlier.'],
  ['Capital & equity',state.capitalMarket?.openedQuarter,10,'Operating Vela, group management, no active or just-closed tender, no acquisition this quarter.'],
  ['PUBLIC PROCUREMENT',state.stateProcurement?.openedQuarter,STATE_START,'Requires the regulatory programme to open.'],
  ['SOVEREIGN CAPITAL',state.sovereignCapital?.openedQuarter,AURELIA_START,'Requires public procurement to open.'],
 ] as const;
 return <details data-testid="campaign-progression"><summary>{gameText('CAMPAIGN PROGRESS')}</summary>
 {entries.map(([name,opened,earliest,condition],i)=><article key={name} className="pop-identity-quarter" data-testid={'progression-'+i}><strong>{gameText(name)}</strong><small>{opened!==undefined?gameText('Opened')+' · '+formatQuarter(opened):gameText('Earliest entry')+' · '+(i===0&&ready.settled<3&&state.campaignIdentity?.startedQuarter===1?formatQuarter(5)+' – '+formatQuarter(6):formatQuarter(earliest))}</small>{opened===undefined&&<p>{gameText(condition)}</p>}{i===0&&opened===undefined&&<p>{gameText('Effective capacity')}: +{formatMW(1)} · {gameText(ready.growth?'Met':'Not met')} · {gameText('Healthy quarters')}: {ready.healthy}/3 · {ready.settled}/3 {gameText('Settled')}. {gameText('Positive operating contribution, no service credits, arrears, unpaid operating bills or breached covenants; company operating.')}</p>}</article>)}
 </details>;
}
export function CampaignIdentityPanel({ state, onAdopt, compact = false }: { state: GameState; onAdopt?: (id: Ambition) => void; compact?: boolean }) {
  const [choice,setChoice] = useState<Ambition>('scale');
  const [expanded,setExpanded] = useState(false);
  const identity = state.campaignIdentity;
  if (!identity) return onAdopt ? <section className="pop-panel pop-identity" data-testid="campaign-identity">
    <h3>{gameText('Establish campaign identity')}</h3><p>{gameText('This older campaign has no recorded ambition. Tracking begins from the current quarter; earlier results are not reconstructed.')}</p>
    <AmbitionSelector value={choice} onChange={setChoice}/><button type="button" className="pop-secondary-button" onClick={() => onAdopt(choice)}>{gameText('Confirm ambition')}</button>
  </section> : null;
  const profile = openingProfile(identity);
  const achievements = campaignAchievements(identity);
  const goals = campaignGoals(identity,measureCampaign(state));
  const rows = identity.quarters.slice().reverse();
  const exportChronicle = () => {
    const url = URL.createObjectURL(new Blob([exportCampaignChronicle(identity,state)],{type:'application/json'}));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'popoly-chronicle.json'; anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url),1000);
  };
  return <section className="pop-panel pop-identity" data-testid="campaign-identity" id="campaign-identity">
    <span className="pop-eyebrow"><Flag size={14}/> {gameText('CAMPAIGN IDENTITY')}</span>
    <h3>{gameText(AMBITION_COPY[identity.ambition].name)}</h3>
    <p>{gameText(AMBITION_COPY[identity.ambition].description)}</p>
    <Goals goals={goals}/>
    {state.progressionVersion===1&&<Progression state={state}/>}
    {profile && <article className="pop-identity-profile" data-testid="opening-profile">
      <span className="pop-eyebrow">{gameText('EIGHT-QUARTER PROFILE')} · {formatQuarter(8)}</span>
      <h3>{gameText(profile.title)}</h3>
      <p>{profile.met} / {profile.goals.length} {gameText('Goals achieved')} · {gameText(profile.partial ? 'Partial historical coverage' : 'Opening complete · Continue freely')}</p>
      <ProfileMetrics metrics={profile.row}/>
      <Goals goals={profile.goals}/>
      <p>{gameText('This profile is fixed at the end of quarter eight. Later sandbox decisions do not overwrite it.')}</p>
    </article>}
    <div className="pop-identity-achievements"><h4><Trophy size={17}/> {gameText('Achievements')}</h4>
      {achievements.length ? achievements.map((entry) => <span key={entry.id}>{gameText(entry.label)} <small>{formatQuarter(entry.quarter)}</small></span>) :
      <p>{gameText('Achievements appear as you earn them.')}</p>}
    </div>
    {!compact && <section className="pop-identity-history"><div className="pop-section-title"><h3>{gameText('Corporate chronicle')}</h3><button type="button" className="pop-secondary-button" data-testid="export-chronicle" onClick={exportChronicle}><Download size={14}/> {gameText('Export chronicle')}</button></div>
      {!rows.length && <p>{gameText('No completed quarters recorded yet.')}</p>}
      {(expanded ? rows : rows.slice(0,8)).map((row) => {
        const event = state.dilemmaHistory?.find((entry) => entry.eventId === row.eventId);
        const copy = event ? dilemmaDescription(event) : undefined;
        return <article key={row.quarter} className="pop-identity-quarter" data-testid={'chronicle-quarter-' + row.quarter}>
          <strong>{formatQuarter(row.quarter)}</strong>
          <div className="pop-identity-metrics"><div><small>{gameText('Revenue')}</small><strong>{formatMillions(row.revenueCents)}</strong></div><div><small>{gameText('Operating cash contribution')}</small><strong>{formatMillions(row.operatingContributionCents)}</strong></div><div><small>{gameText('Effective capacity')}</small><strong>{formatMW(row.effectiveMW,2)}</strong></div></div>
          {copy && <p>{gameText(copy.title)} · {gameText(copy.label)}</p>}
          {row.riskOutcomes.map((entry) => <p key={entry}>{gameText('Milestone')}: {entry}</p>)}
          {row.projectsCompleted.map((id) => <p key={id}>{gameText('Project completed')}: {gameText(getInitiativeDefinition(id)?.name ?? id)}</p>)}
          {row.renewalsAccepted.length > 0 && <p>{gameText('Renewal accepted')}: {row.renewalsAccepted.join(', ')}</p>}
          <small>{gameText('Investment')}: {formatMillions(row.investmentCents)} · {gameText('Service credits')}: {formatMillions(row.serviceCreditCents)}</small>
        </article>;
      })}
      {rows.length > 8 && <button type="button" className="pop-secondary-button" onClick={() => setExpanded(!expanded)}>{gameText(expanded ? 'Show recent quarters' : 'Show full chronicle')}</button>}
    </section>}
  </section>;
}
