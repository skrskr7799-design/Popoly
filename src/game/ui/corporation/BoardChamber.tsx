import {SceneArt} from '../../art/SceneArt';
import type {GameState} from '../../domain/types';
import {mandatePressure} from '../../systems/corporateMandates';
import {boardBallot,boardApproved} from '../../systems/executiveManagement';
import {gameText} from '../../../i18n/game';
import './board-chamber.css';

export function BoardChamber({state}:{state:GameState}){
 const growth=boardBallot(state,'growth'),technical=boardBallot(state,'technical');
 const name=(id:string)=>state.organizations.find(o=>o.id===id)?.name??id;
 const proposals=[{label:'Growth mandate',votes:growth},{label:'Technical mandate',votes:technical}];
 return <div className="pop-board-chamber" data-testid="board-chamber">
  <div className="pop-board-room"><SceneArt id="boardroom" sizes="(max-width: 820px) 100vw, 1000px"/><div className="pop-board-seat-map" aria-label={gameText('Board seat allocation')}>{growth.flatMap(v=>Array.from({length:v.seats},(_,i)=><div className="pop-board-seat" key={v.ownerId+':'+i} data-testid="board-seat" data-holding={v.ownerId===state.holding.organizationId}><span>{name(v.ownerId).split(' ').filter(w=>/^[\p{L}]/u.test(w)).map(w=>w[0]).slice(0,2).join('')}</span><small>{name(v.ownerId)}</small></div>))}</div>
  <div className="pop-board-table"><span>{gameText('Board voting ledger')}</span><strong>{growth.reduce((n,v)=>n+v.seats,0)} {gameText('board seats')}</strong></div></div>
  <div className="pop-board-proposals">{proposals.map(({label,votes})=>{const support=votes.reduce((n,v)=>n+(v.support?v.seats:0),0),total=votes.reduce((n,v)=>n+v.seats,0);return <article key={label}><div><span>{gameText(label)}</span><strong>{support} / {total} · {gameText(boardApproved(votes)?'Approved':'Rejected')}</strong></div><div className="pop-board-vote-track" aria-hidden="true">{votes.flatMap(v=>Array.from({length:v.seats},(_,i)=><i key={v.ownerId+':'+i} data-support={v.support}/>))}</div>{votes.filter(v=>v.seats>0).map(v=><small key={v.ownerId}>{name(v.ownerId)} · {v.seats} · {gameText(v.support?'In favor':'Against')}</small>)}</article>;})}</div>
  {mandatePressure(state).length>0&&<p data-testid="board-confidence-warning">{gameText('Unresolved shareholder promises can reduce support for growth. Technical and retention votes are unchanged.')}</p>}
  <p>{gameText('Current mandate assessment; not a completed executive transaction.')}</p>
 </div>;
}
