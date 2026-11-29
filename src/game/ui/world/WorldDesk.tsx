import {RadioTower,History,Newspaper,ArrowDownRight} from 'lucide-react';
import {gameText} from '../../../i18n/game';
import {SceneArt} from '../../art/SceneArt';
import type {GameState} from '../../domain/types';
import type {QuarterReport} from '../../systems/quarterReport';
import type {ArtId} from '../../art/assets';
import {formatQuarter} from '../format';
import {pressHeadlines,pressArt} from './worldArt';
import './world-desk.css';

const actorArt:Record<string,ArtId>={
 'demand-growth':'global-markets','capacity-expansion-started':'industrial-complex','capacity-expansion-completed':'nodeworks-datacenter','capacity-expansion-delayed':'industrial-complex','equipment-procurement-delayed':'event-equipment-shortage','equipment-delivery-delayed':'event-equipment-shortage','energy-price-adjustment':'energy-infrastructure','regulatory-review':'event-regulatory-review','customer-allocation':'negotiations','competitor-commercial-terms':'negotiations','contract-expired':'negotiations'
};
export function WorldDesk({state,shipments,quotes}:{state:GameState;shipments:number;quotes:number}){
 const sections=[{id:'world-decisions',label:'Decision desk',icon:RadioTower},{id:'world-news',label:'Published news',icon:Newspaper},{id:'event-chronicle',label:'Event chronicle',icon:History},{id:'campaign-identity',label:'Corporate chronicle',icon:History}];
 return <><section className="pop-world-hero" data-testid="world-desk"><SceneArt id="intelligence-center" priority/><div><span>{gameText('WORLD SIGNALS')} · {formatQuarter(state.quarter)}</span><h2>{gameText('World bulletin')}</h2><p>{gameText('The world keeps moving. Respond to interruptions, secure limited offers and track delivery commitments.')}</p></div><aside><div><strong>{shipments}</strong><small>{gameText('Supply disruptions')}</small></div><div><strong>{quotes}</strong><small>{gameText('Supplier offers')}</small></div></aside></section>
 <nav className="pop-world-nav" aria-label={gameText('World desk sections')}>{sections.filter(s=>s.id!=="campaign-identity"||state.campaignIdentity).map(({id,label,icon:Icon})=><button type="button" key={id} data-testid={'world-jump-'+id} onClick={()=>{const el=document.getElementById(id);if(el){el.setAttribute('tabindex','-1');el.focus({preventScroll:true});el.scrollIntoView({block:'start',behavior:'instant'});}}}><Icon size={16}/>{gameText(label)}<ArrowDownRight size={12}/></button>)}</nav>
 </>;
}
export function WorldNews({state,report}:{state:GameState;report?:QuarterReport}){
 const stories=state.pressReputation?.stories??[];
 const actions=report?.actorActions??[];
 const news:{id:string;quarter:number;source:string;title:string;art:ArtId;detail:string}[]=[
 ...stories.slice(-12).map(s=>({id:'press:'+s.quarter,quarter:s.quarter,source:'Regional Herald',title:pressHeadlines[s.kind],art:pressArt[s.kind],detail:gameText('Evidence quarter')+': '+formatQuarter(s.evidenceQuarter)})),
 ...actions.map((a,i)=>({id:'actor:'+i,quarter:report!.quarter,source:state.organizations.find(o=>o.id===a.actorId)?.name??a.actorId,title:a.summary,art:actorArt[a.kind]??'strategic-center',detail:gameText('Reported action')}))
 ].sort((a,b)=>b.quarter-a.quarter||a.id.localeCompare(b.id));
 return <section className="pop-panel pop-world-news" id="world-news" data-testid="world-news"><span className="pop-eyebrow">{gameText('PUBLIC RECORD')}</span><h2>{gameText('Published news')}</h2><p>{gameText('Latest resolved-quarter actor reports and published press archive. Illustrations provide context, not additional evidence.')}</p>
 {news.length?<div className="pop-world-news-grid">{news.map(n=><article key={n.id} data-testid="world-news-entry"><div className="pop-world-news-art"><SceneArt id={n.art} sizes="(max-width: 820px) 100vw, 600px"/></div><div className="pop-world-news-copy"><small>{gameText(n.source)} · {formatQuarter(n.quarter)}</small><h3>{gameText(n.title)}</h3><p>{n.detail}</p><span>{gameText('Reported')}</span></div></article>)}</div>:<p>{gameText('No published reports yet.')}</p>}
 </section>;
}
