import {SceneArt} from '../art/SceneArt';
import {characterArt} from './characters/characterArt';
import './characters/dossiers.css';
import { useState } from 'react';
import { gameText } from '../../i18n/game';
import type { GameState } from '../domain/types';
import { getPublicCharacters } from '../systems/characters';
import { formatQuarter } from './format';

export function CharacterDossiers({ state }: { state: GameState }) {
  const dossiers = getPublicCharacters(state);
  const [selected, setSelected] = useState<string>('mara-voss');
  const current = dossiers.find((item) => item.id === selected) ?? dossiers[0];
  if (!current) return null;
  const organization = (id: string) => state.organizations.find((item) => item.id === id)?.name ?? id;
  return <section className="pop-panel pop-character-section pop-dossier-workspace" id="character-dossiers" data-testid="character-dossiers">
    <span className="pop-eyebrow">{gameText('PEOPLE BEHIND THE MARKET')}</span><h2>{gameText('Character dossiers')}</h2>
    <p className="pop-muted">{gameText('Known roles, observed actions and uncertain intentions. Private traits and negotiating limits are not disclosed.')}</p>
    <div className="pop-character-layout">
      <div className="pop-character-roster" aria-label={gameText('Character dossiers')}>
        {dossiers.map((item) => <button type="button" data-testid={'character-' + item.id} key={item.id} aria-pressed={current.id === item.id} onClick={() => setSelected(item.id)}>
          <div className="pop-character-mark pop-dossier-avatar" aria-hidden="true"><SceneArt id={characterArt[item.id]} sizes="64px"/><span>{item.name.split(' ').map((word) => word[0]).slice(0,2).join('')}</span></div>
          <span><strong>{gameText(item.name)}</strong><small>{organization(item.organizationId)}</small></span>
        </button>)}
      </div>
      <article className="pop-character-detail" data-testid="character-detail">
        <div className="pop-dossier-hero"><div className="pop-dossier-portrait"><SceneArt id={characterArt[current.id]} alt={gameText(current.name)}/></div><div className="pop-dossier-intro"><span className="pop-eyebrow">{gameText(current.role)}</span><h3>{gameText(current.name)}</h3><p>{organization(current.organizationId)} · {gameText(current.reputation)}</p><span className="pop-dossier-public">{gameText("Public dossier")}</span></div></div>
        <div className="pop-dossier-evidence"><h4>{gameText('Known priorities')}</h4><p>{gameText(current.priority)}</p>
        <h4>{gameText('Intelligence assessment')}</h4>
        {current.signal ? <div className="pop-character-signal"><strong>{gameText(current.signal.label)}</strong><small>{gameText('Estimated')} · {gameText('Confidence')} {Math.round(current.signal.confidence * 100)}% · {formatQuarter(current.signal.observedQuarter)}</small><div className="pop-dossier-confidence" aria-hidden="true"><i style={{width:Math.round(current.signal.confidence*100)+'%'}}/></div></div> : <p className="pop-muted">{gameText('No reliable indication of the next move.')}</p>}
        {current.dimensions?.map(d=><details key={d.label} data-testid="reputation-dimension"><summary>{gameText(d.label)} · +{d.positive.length} / −{d.negative.length}</summary>{[...d.positive,...d.negative].sort((a,b)=>b.quarter-a.quarter).map((e,i)=><div className="pop-character-memory" key={i}><small>{formatQuarter(e.quarter)}</small><span>{gameText(e.label)}</span></div>)}</details>)}
        <h4>{gameText('Observed interactions')}</h4>
        {current.memories.length ? current.memories.map((entry, index) => <div className="pop-character-memory" key={entry.quarter + ':' + index}><small>{formatQuarter(entry.quarter)}</small><span>{gameText(entry.label)}</span></div>) : <p>{gameText('No recorded interactions yet.')}</p>}
      </div></article>
    </div>
  </section>;
}
