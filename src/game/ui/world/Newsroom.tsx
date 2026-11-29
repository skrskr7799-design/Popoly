import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowUpRight} from 'lucide-react';
import {gameText,useGameLocale} from '../../../i18n/game';
import {formatGameMessage} from '../../../i18n/gameMessages';
import type {GameState} from '../../domain/types';
import {EditorialArt} from '../../art/EditorialArt';
import {projectNews,newsSources,type NewsItem,type NewsSource,type NewsCategory} from '../../news/projectNews';
import {editorialIdentity,editorialTopics,editorialLayouts,editorialCopy as copy,editorialHeadlines,editorialQuarter} from '../../news/editorial';
import './newsroom.css';

function Masthead({source}:{source:NewsSource}){
 const locale=useGameLocale();
 const identity=editorialIdentity[source];
 return <header className="news-masthead"><span className="news-mark" aria-hidden="true">{identity.mark}</span><div><strong>{newsSources[source]}</strong><small>{identity.tagline[locale]}</small></div></header>;
}
function Publication({item,subject,onBack}:{item:NewsItem;subject:string;onBack:()=>void}){
 const locale=useGameLocale();
 const heading=useRef<HTMLHeadingElement>(null);
 const reader=useRef<HTMLDivElement>(null);
 useEffect(()=>{heading.current?.focus({preventScroll:true});reader.current?.scrollIntoView({block:'start',behavior:'instant'});},[]);
 const facts=[[copy.subject[locale],subject],[copy.published[locale],editorialQuarter(item.publishedQuarter,locale)],[copy.evidence[locale],editorialQuarter(item.evidenceQuarter,locale)],[copy.status[locale],copy[item.status][locale]]];
 return <div ref={reader} className="news-reader" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();onBack();}}}>
  <button type="button" className="pop-secondary-button news-back" data-testid="news-back" onClick={onBack}><ArrowLeft size={16}/>{copy.back[locale]}</button>
  <article className="news-publication" data-outlet={item.sourceId} data-layout={item.layout} data-testid="news-publication" data-news-id={item.id}>
   <Masthead source={item.sourceId}/>
   <div className="news-paper">
    <div className="news-kicker">{editorialTopics[item.category][locale]} <span>·</span> {editorialLayouts[item.layout][locale]}</div>
    <h2 ref={heading} tabIndex={-1}>{editorialHeadlines[item.templateId][locale]}</h2>
    <div className="news-byline">{editorialQuarter(item.publishedQuarter,locale)} <span>·</span> {copy[item.status][locale]}</div>
    <figure><div className="news-cover"><EditorialArt item={item} sizes="(max-width: 820px) 100vw, 960px"/></div><figcaption>{copy.context[locale]}</figcaption></figure>
    <div className="news-body"><div className="news-prose"><h3>{copy.body[locale]}</h3><p>{formatGameMessage(item.templateId,locale)}</p></div><aside className="news-facts"><h3>{copy.facts[locale]}</h3><dl>{facts.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></aside></div>
   </div>
  </article>
  {item.sourceId==='regional-herald'&&<button type="button" className="pop-secondary-button news-back" onClick={()=>{onBack();const el=document.getElementById('world-decisions');if(el){el.setAttribute('tabindex','-1');requestAnimationFrame(()=>{el.focus();el.scrollIntoView({block:'start'});});}}}>{copy.press[locale]}<ArrowUpRight size={16}/></button>}
 </div>;
}
export function Newsroom({state}:{state:GameState}){
 const locale=useGameLocale();
 const [source,setSource]=useState<NewsSource|'all'>('all');
 const [topic,setTopic]=useState<NewsCategory|'all'>('all');
 const [status,setStatus]=useState<NewsItem['status']|'all'>('all');
 const [quarter,setQuarter]=useState('all');
 const [limit,setLimit]=useState(12);
 const [selected,setSelected]=useState<string|null>(null);
 const returnFocus=useRef<string|null>(null);
 const feedRef=useRef<HTMLDivElement>(null);
 const all=projectNews(state);
 const item=all.find(n=>n.id===selected);
 const news=all.filter(n=>(source==='all'||n.sourceId===source)&&(topic==='all'||n.category===topic)&&(status==='all'||n.status===status)&&(quarter==='all'||String(n.publishedQuarter)===quarter));
 const quarters=[...new Set(all.map(n=>n.publishedQuarter))];
 const subject=(n:NewsItem)=>state.organizations.find(o=>o.id===n.subjectId)?.name??n.subjectId;
 useEffect(()=>{if(!item&&returnFocus.current){const id=returnFocus.current;returnFocus.current=null;feedRef.current?.querySelectorAll<HTMLButtonElement>('[data-news-open]').forEach(button=>{if(button.dataset.newsOpen===id)button.focus();});}},[item]);
 return <section className="pop-panel pop-world-news pop-newsroom" id="world-news" data-testid="world-news">
  <span className="pop-eyebrow">{gameText('PUBLIC RECORD')}</span><h2>{gameText('Published news')}</h2>
  {item?<Publication item={item} subject={subject(item)} onBack={()=>setSelected(null)}/>:<div ref={feedRef}>
   <p>{gameText('Archived public reports and verified press stories. Illustrations provide context, not additional evidence.')}</p>
   <div className="news-source-grid" role="group" aria-label={gameText('News source')}>
    <button type="button" className="news-source-all" aria-pressed={source==='all'} data-testid="news-filter-all" onClick={()=>{setSource('all');setLimit(12);}}>{gameText('All publications')} <strong>{all.length}</strong></button>
    {(Object.keys(newsSources) as NewsSource[]).map(id=><button type="button" key={id} data-outlet={id} aria-pressed={source===id} data-testid={'news-filter-'+id} onClick={()=>{setSource(id);setLimit(12);}}><span className="news-mark" aria-hidden="true">{editorialIdentity[id].mark}</span><span><strong>{newsSources[id]}</strong><small>{editorialIdentity[id].tagline[locale]}</small></span><span className="news-source-count">{all.filter(n=>n.sourceId===id).length}</span></button>)}
   </div>
   <div className="news-filters">
    <label>{copy.topic[locale]}<select data-testid="news-topic" value={topic} onChange={e=>{setTopic(e.target.value as NewsCategory|'all');setLimit(12);}}><option value="all">{copy.all[locale]}</option>{(Object.keys(editorialTopics) as NewsCategory[]).map(t=><option key={t} value={t}>{editorialTopics[t][locale]}</option>)}</select></label>
    <label>{copy.status[locale]}<select data-testid="news-status" value={status} onChange={e=>{setStatus(e.target.value as NewsItem['status']|'all');setLimit(12);}}><option value="all">{copy.all[locale]}</option><option value="reported">{copy.reported[locale]}</option><option value="confirmed">{copy.confirmed[locale]}</option></select></label>
    <label>{copy.quarter[locale]}<select data-testid="news-quarter" value={quarter} onChange={e=>{setQuarter(e.target.value);setLimit(12);}}><option value="all">{copy.all[locale]}</option>{quarters.map(q=><option key={q} value={q}>{editorialQuarter(q,locale)}</option>)}</select></label>
   </div>
   <div className="news-result-count" aria-live="polite">{copy.count[locale]}: {news.length}</div>
   {news.length?<div className="pop-world-news-grid news-feed">{news.slice(0,limit).map(n=><article key={n.id} data-testid="world-news-entry" data-news-id={n.id} data-news-source={n.sourceId} data-outlet={n.sourceId}>
    <Masthead source={n.sourceId}/><div className="pop-world-news-art"><EditorialArt item={n} sizes="(max-width: 820px) 100vw, 600px"/></div>
    <div className="pop-world-news-copy"><small>{editorialTopics[n.category][locale]} · {editorialQuarter(n.publishedQuarter,locale)}</small><h3>{editorialHeadlines[n.templateId][locale]}</h3><p>{subject(n)} · {copy[itemStatus(n)][locale]}</p><button type="button" className="news-open" data-news-open={n.id} data-testid="news-open" onClick={()=>{returnFocus.current=n.id;setSelected(n.id);}}>{copy.read[locale]}<ArrowUpRight size={15}/></button></div>
   </article>)}</div>:<p role="status">{all.length?copy.empty[locale]:gameText('No published reports yet.')}</p>}
   {limit<news.length&&<button type="button" className="pop-secondary-button news-more" data-testid="news-load-more" onClick={()=>setLimit(v=>v+12)}>{gameText('Load more publications')}</button>}
  </div>}
 </section>;
}
function itemStatus(item:NewsItem){return item.status;}
