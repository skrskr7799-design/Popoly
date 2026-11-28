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
  return <section className="pop-panel pop-character-section" id="character-dossiers" data-testid="character-dossiers">
    <span className="pop-eyebrow">{gameText('PEOPLE BEHIND THE MARKET')}</span><h2>{gameText('Character dossiers')}</h2>
    <p className="pop-muted">{gameText('Known roles, observed actions and uncertain intentions. Private traits and negotiating limits are not disclosed.')}</p>
    <div className="pop-character-layout">
      <div className="pop-character-roster" aria-label={gameText('Character dossiers')}>
        {dossiers.map((item) => <button type="button" data-testid={'character-' + item.id} key={item.id} aria-pressed={current.id === item.id} onClick={() => setSelected(item.id)}>
          <span className="pop-character-mark">{item.name.split(' ').map((word) => word[0]).slice(0,2).join('')}</span>
          <span><strong>{gameText(item.name)}</strong><small>{organization(item.organizationId)}</small></span>
        </button>)}
      </div>
      <article className="pop-character-detail" data-testid="character-detail">
        <span className="pop-eyebrow">{gameText(current.role)}</span><h3>{gameText(current.name)}</h3>
        <p>{organization(current.organizationId)} · {gameText(current.reputation)}</p>
        <h4>{gameText('Known priorities')}</h4><p>{gameText(current.priority)}</p>
        <h4>{gameText('Intelligence assessment')}</h4>
        {current.signal ? <div className="pop-character-signal"><strong>{gameText(current.signal.label)}</strong><small>{gameText('Estimated')} · {gameText('Confidence')} {Math.round(current.signal.confidence * 100)}% · {formatQuarter(current.signal.observedQuarter)}</small></div> : <p className="pop-muted">{gameText('No reliable indication of the next move.')}</p>}
        <h4>{gameText('Observed interactions')}</h4>
        {current.memories.length ? current.memories.map((entry, index) => <div className="pop-character-memory" key={entry.quarter + ':' + index}><small>{formatQuarter(entry.quarter)}</small><span>{gameText(entry.label)}</span></div>) : <p>{gameText('No recorded interactions yet.')}</p>}
      </article>
    </div>
  </section>;
}
