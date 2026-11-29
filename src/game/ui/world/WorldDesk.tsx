import {RadioTower,History,Newspaper,ArrowDownRight} from 'lucide-react';
import {gameText} from '../../../i18n/game';
import {SceneArt} from '../../art/SceneArt';
import type {GameState} from '../../domain/types';
import {formatQuarter} from '../format';
import {useState} from 'react';
import {useGameLocale} from '../../../i18n/game';
import {formatGameMessage} from '../../../i18n/gameMessages';
import {projectNews,newsSources,type NewsSource} from '../../news/projectNews';
import './world-desk.css';

export function WorldDesk({state,shipments,quotes}:{state:GameState;shipments:number;quotes:number}){
 const sections=[{id:'world-decisions',label:'Decision desk',icon:RadioTower},{id:'world-news',label:'Published news',icon:Newspaper},{id:'event-chronicle',label:'Event chronicle',icon:History},{id:'campaign-identity',label:'Corporate chronicle',icon:History}];
 return <><section className="pop-world-hero" data-testid="world-desk"><SceneArt id="intelligence-center" priority/><div><span>{gameText('WORLD SIGNALS')} · {formatQuarter(state.quarter)}</span><h2>{gameText('World bulletin')}</h2><p>{gameText('The world keeps moving. Respond to interruptions, secure limited offers and track delivery commitments.')}</p></div><aside><div><strong>{shipments}</strong><small>{gameText('Supply disruptions')}</small></div><div><strong>{quotes}</strong><small>{gameText('Supplier offers')}</small></div></aside></section>
 <nav className="pop-world-nav" aria-label={gameText('World desk sections')}>{sections.filter(s=>s.id!=="campaign-identity"||state.campaignIdentity).map(({id,label,icon:Icon})=><button type="button" key={id} data-testid={'world-jump-'+id} onClick={()=>{const el=document.getElementById(id);if(el){el.setAttribute('tabindex','-1');el.focus({preventScroll:true});el.scrollIntoView({block:'start',behavior:'instant'});}}}><Icon size={16}/>{gameText(label)}<ArrowDownRight size={12}/></button>)}</nav>
 </>;
}
export function WorldNews({state}:{state:GameState}){
 const locale=useGameLocale();
 const [source,setSource]=useState<NewsSource|'all'>('all');
 const [limit,setLimit]=useState(12);
 const all=projectNews(state);
 const news=all.filter(n=>source==='all'||n.sourceId===source);
 const sources=(Object.keys(newsSources) as NewsSource[]).filter(id=>all.some(n=>n.sourceId===id));
 return <section className="pop-panel pop-world-news" id="world-news" data-testid="world-news"><span className="pop-eyebrow">{gameText('PUBLIC RECORD')}</span><h2>{gameText('Published news')}</h2><p>{gameText('Archived public reports and verified press stories. Illustrations provide context, not additional evidence.')}</p>
 <div className="pop-world-filters" role="group" aria-label={gameText('News source')}><button type="button" aria-pressed={source==='all'} onClick={()=>{setSource('all');setLimit(12);}} data-testid="news-filter-all">{gameText('All publications')}</button>{sources.map(id=><button type="button" key={id} aria-pressed={source===id} onClick={()=>{setSource(id);setLimit(12);}} data-testid={'news-filter-'+id}>{newsSources[id]}</button>)}</div>
 {news.length?<div className="pop-world-news-grid">{news.slice(0,limit).map(n=><article key={n.id} data-testid="world-news-entry" data-news-id={n.id} data-news-source={n.sourceId}><div className="pop-world-news-art"><SceneArt id={n.art} sizes="(max-width: 820px) 100vw, 600px"/></div><div className="pop-world-news-copy"><small>{newsSources[n.sourceId]} · {formatQuarter(n.publishedQuarter)}</small><h3>{formatGameMessage(n.templateId,locale)}</h3><p>{gameText(state.organizations.find(o=>o.id===n.subjectId)?.name??n.subjectId)} · {gameText('Evidence quarter')}: {formatQuarter(n.evidenceQuarter)}</p><span>{gameText(n.status==='confirmed'?'Confirmed':'Reported')}</span></div></article>)}</div>:<p>{gameText('No published reports yet.')}</p>}
 {limit<news.length&&<button type="button" className="pop-secondary-button" data-testid="news-load-more" onClick={()=>setLimit(v=>v+12)}>{gameText('Load more publications')}</button>}
 </section>;
}
