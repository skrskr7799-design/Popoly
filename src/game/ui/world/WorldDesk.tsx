import {RadioTower,History,Newspaper,ArrowDownRight} from 'lucide-react';
import {gameText} from '../../../i18n/game';
import {SceneArt} from '../../art/SceneArt';
import type {GameState} from '../../domain/types';
import {formatQuarter} from '../format';
import {GrandTenderBrief} from './GrandTenderBrief';
import {ForecastPanel} from './ForecastPanel';
import {Newsroom} from './Newsroom';
import './world-desk.css';

export function WorldDesk({state,shipments,quotes}:{state:GameState;shipments:number;quotes:number}){
 const sections=[...(state.narrativeVersion===1?[{id:'world-forecast',label:'Forward watch',icon:RadioTower}]:[]),{id:'world-decisions',label:'Decision desk',icon:RadioTower},{id:'world-news',label:'Published news',icon:Newspaper},{id:'event-chronicle',label:'Event chronicle',icon:History},{id:'campaign-identity',label:'Corporate chronicle',icon:History}];
 return <><section className="pop-world-hero" data-testid="world-desk"><SceneArt id="intelligence-center" priority/><div><span>{gameText('WORLD SIGNALS')} · {formatQuarter(state.quarter)}</span><h2>{gameText('World bulletin')}</h2><p>{gameText('The world keeps moving. Respond to interruptions, secure limited offers and track delivery commitments.')}</p></div><aside><div><strong>{shipments}</strong><small>{gameText('Supply disruptions')}</small></div><div><strong>{quotes}</strong><small>{gameText('Supplier offers')}</small></div></aside></section>
 <nav className="pop-world-nav" aria-label={gameText('World desk sections')}>{sections.filter(s=>s.id!=="campaign-identity"||state.campaignIdentity).map(({id,label,icon:Icon})=><button type="button" key={id} data-testid={'world-jump-'+id} onClick={()=>{const el=document.getElementById(id);if(el){el.setAttribute('tabindex','-1');el.focus({preventScroll:true});el.scrollIntoView({block:'start',behavior:'instant'});}}}><Icon size={16}/>{gameText(label)}<ArrowDownRight size={12}/></button>)}</nav>
 <GrandTenderBrief state={state}/>
 <ForecastPanel state={state}/>
 </>;
}
export function WorldNews({state}:{state:GameState}){return <Newsroom state={state}/>;}
