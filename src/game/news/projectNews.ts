import {rivalEvidence,type RivalPublicSignal} from '../systems/rivalEconomy';
import type {GameState} from '../domain/types';
import type {ArtId} from '../art/assets';
import type {GameMessageId} from '../../i18n/gameMessages';
import type {StoryKind} from '../systems/pressReputation';
import {actorNewsKinds,type ActorNewsId} from './archive';

export const newsSources={
 'regional-herald':'Regional Herald',
 'grid-bulletin':'Grid Bulletin',
 'market-wire':'Market Wire',
 'regulatory-dispatch':'Regulatory Dispatch',
 'industrial-ledger':'Industrial Ledger',
 'insider-brief':'Insider Brief',
} as const;
export type NewsSource=keyof typeof newsSources;
export type NewsCategory='markets'|'infrastructure'|'industry'|'regulation'|'reputation'|'intelligence';
export type NewsTemplate='article'|'market-brief'|'official-bulletin'|'sector-report'|'evidence-brief';
export interface NewsItem{
 id:string;templateId:GameMessageId;sourceId:NewsSource;category:NewsCategory;layout:NewsTemplate;
 publishedQuarter:number;evidenceQuarter:number;subjectId:string;status:'reported'|'confirmed';art:ArtId;
}
type Editorial=Pick<NewsItem,'sourceId'|'category'|'layout'|'art'>;
const market=(art:ArtId):Editorial=>({sourceId:'market-wire',category:'markets',layout:'market-brief',art});
const industry=(art:ArtId):Editorial=>({sourceId:'industrial-ledger',category:'industry',layout:'sector-report',art});
const grid=(art:ArtId):Editorial=>({sourceId:'grid-bulletin',category:'infrastructure',layout:'official-bulletin',art});
const routing:Record<typeof actorNewsKinds[ActorNewsId],Editorial>={
 'demand-growth':market('global-markets'),
 'competitor-commercial-terms':market('negotiations'),
 'capacity-expansion-completed':industry('nodeworks-datacenter'),
 'equipment-delivery-delayed':industry('event-equipment-shortage'),
 'capacity-expansion-delayed':industry('industrial-complex'),
 'capacity-expansion-started':industry('industrial-complex'),
 'equipment-procurement-delayed':industry('event-equipment-shortage'),
 'contract-expired':market('negotiations'),
 'customer-allocation':market('negotiations'),
 'energy-price-adjustment':grid('energy-infrastructure'),
 'regulatory-review':{sourceId:'regulatory-dispatch',category:'regulation',layout:'official-bulletin',art:'event-regulatory-review'},
};
const pressArt:Record<StoryKind,ArtId>={
 'cyber-incident':'event-cyber-incident','service-leak':'event-press-leak','supplier-booking':'industrial-complex','grid-payment-delay':'event-rival-distress','factory-expansion':'industrial-complex',
};
export const rivalPublicationId=(e:RivalPublicSignal)=>e.kind==='equipment-sold'?'rival:sale:'+e.quarter:'bulletin:'+e.kind+':'+e.quarter;
/** No invented old actor events. Existing press archive is already persisted and verified. */
export function projectNews(state:GameState):NewsItem[]{
 const actors:NewsItem[]=(state.newsArchive?.records??[]).map(r=>({
  id:r.id,templateId:r.templateId,...routing[actorNewsKinds[r.templateId]],publishedQuarter:r.publishedQuarter,evidenceQuarter:r.evidenceQuarter,subjectId:r.actorId,status:'reported',
 }));
 const press:NewsItem[]=(state.pressReputation?.stories??[]).map(s=>({
  id:'press:'+s.quarter+':'+s.kind,templateId:`press.${s.kind}`,sourceId:'regional-herald',category:'reputation',layout:'article',publishedQuarter:s.quarter,evidenceQuarter:s.evidenceQuarter,subjectId:s.subjectId,status:'confirmed',art:pressArt[s.kind],
 }));
 const sales:NewsItem[]=rivalEvidence(state,state.quarter,state.quarter-31).filter(e=>e.kind==='equipment-sold').flatMap<NewsItem>(e=>[
  {id:'rival:sale:'+e.quarter,templateId:'rival.equipment-sale',...industry('event-rival-distress'),publishedQuarter:e.quarter,evidenceQuarter:e.quarter,subjectId:'kestrel-compute',status:'confirmed'},
  {id:'rival:power:'+e.quarter,templateId:'rival.power-release',...grid('energy-infrastructure'),publishedQuarter:e.quarter,evidenceQuarter:e.quarter,subjectId:'kestrel-compute',status:'confirmed'},
 ]);
 const bulletins:NewsItem[]=state.narrativeVersion===1?rivalEvidence(state,state.quarter,state.quarter-31).flatMap<NewsItem>(e=>e.kind==='equipment-sold'?[]:[{
  id:rivalPublicationId(e),templateId:e.kind==='equipment-booked'?'rival.booking-bulletin':'rival.payment-bulletin',
  ...(e.kind==='equipment-booked'?industry('industrial-complex'):grid('energy-infrastructure')),
  publishedQuarter:e.quarter,evidenceQuarter:e.quarter,subjectId:'kestrel-compute',status:'confirmed',
 }]):[];
 return [...actors,...press,...sales,...bulletins].sort((a,b)=>b.publishedQuarter-a.publishedQuarter||(a.id<b.id?-1:a.id>b.id?1:0));
}
