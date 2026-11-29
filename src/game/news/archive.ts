import type { GameState, ValidationIssue } from '../domain/types';
import type { QuarterReport } from '../systems/quarterReport';
import { messageIdForSource, type GameMessageId } from '../../i18n/gameMessages';

/** Only allow evidence already emitted by the public quarterly report. */
export const actorNewsKinds = {
 'actor.demand-growth':'demand-growth',
 'actor.terms-tight':'competitor-commercial-terms',
 'actor.terms-competitive':'competitor-commercial-terms',
 'actor.expansion-completed':'capacity-expansion-completed',
 'actor.equipment-delivery-delayed':'equipment-delivery-delayed',
 'actor.expansion-delayed':'capacity-expansion-delayed',
 'actor.expansion-started':'capacity-expansion-started',
 'actor.equipment-procurement-delayed':'equipment-procurement-delayed',
 'actor.contract-expired':'contract-expired',
 'actor.customer-allocation':'customer-allocation',
 'actor.energy-tight':'energy-price-adjustment',
 'actor.energy-adjusted':'energy-price-adjustment',
 'actor.regulatory-review':'regulatory-review',
} as const satisfies Partial<Record<GameMessageId,string>>;
export type ActorNewsId=keyof typeof actorNewsKinds;
export type ActorNewsRecord={id:string;templateId:ActorNewsId;actorId:string;evidenceQuarter:number;publishedQuarter:number;occurrence:number};
export interface NewsArchive {version:1;records:ActorNewsRecord[]}
export const NEWS_RETENTION_QUARTERS=32;
export const NEWS_RECORD_LIMIT=512;
const isTemplate=(id:unknown):id is ActorNewsId=>typeof id==='string'&&Object.hasOwn(actorNewsKinds,id);
const isRecord=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);
const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=1;
const key=(q:number,actor:string,template:ActorNewsId,n:number)=>`actor:${q}:${actor}:${template}:${n}`;
function matchesActor(template:ActorNewsId,actor:string){
 if(template==='actor.contract-expired')return true;
 if(template==='actor.demand-growth'||template==='actor.customer-allocation')return actor==='asterion-ai';
 if(template==='actor.energy-tight'||template==='actor.energy-adjusted')return actor==='solara-grid';
 if(template==='actor.regulatory-review')return actor==='regional-infrastructure-authority';
 return actor==='kestrel-compute';
}
export function isNewsArchive(value:unknown):value is NewsArchive{
 return isRecord(value)&&value.version===1&&Object.keys(value).length===2&&Array.isArray(value.records)&&value.records.length<=NEWS_RECORD_LIMIT&&value.records.every(r=>
  isRecord(r)&&Object.keys(r).length===6&&isTemplate(r.templateId)&&typeof r.actorId==='string'&&r.actorId.length<=128&&integer(r.evidenceQuarter)&&integer(r.publishedQuarter)&&integer(r.occurrence)&&
  r.publishedQuarter===r.evidenceQuarter+1&&matchesActor(r.templateId,r.actorId)&&r.id===key(r.evidenceQuarter,r.actorId,r.templateId,r.occurrence));
}
export function compareNews(a:ActorNewsRecord,b:ActorNewsRecord){return a.publishedQuarter-b.publishedQuarter||(a.id<b.id?-1:a.id>b.id?1:0);}
export function validateNewsArchive(state:GameState):ValidationIssue[]{
 const archive=state.newsArchive;if(archive===undefined)return [];
 const invalid=()=>[{code:'news.archive_invalid',message:'Public news archive is invalid.'}];
 if(!isNewsArchive(archive))return invalid();
 const ids=new Set<string>();
 for(let i=0;i<archive.records.length;i++){
  const r=archive.records[i]!;
  if(ids.has(r.id)||r.publishedQuarter>state.quarter||r.publishedQuarter<=state.quarter-NEWS_RETENTION_QUARTERS||!state.organizations.some(o=>o.id===r.actorId)||(i>0&&compareNews(archive.records[i-1]!,r)>=0))return invalid();
  ids.add(r.id);
 }
 return [];
}
/** Projection is idempotent; press stories already have their own authoritative archive. */
export function recordPublicNews(state:GameState,report:QuarterReport):GameState{
 if(report.quarter+1!==state.quarter)return state;
 const records=new Map((state.newsArchive?.records??[]).map(r=>[r.id,r]));
 const counts=new Map<string,number>();
 for(const action of report.actorActions??[]){
  const templateId=messageIdForSource(action.summary);
  if(!isTemplate(templateId)||actorNewsKinds[templateId]!==action.kind||!matchesActor(templateId,action.actorId)||!state.organizations.some(o=>o.id===action.actorId))continue;
  const base=action.actorId+':'+templateId;
  const occurrence=(counts.get(base)??0)+1;counts.set(base,occurrence);
  const id=key(report.quarter,action.actorId,templateId,occurrence);
  records.set(id,{id,templateId,actorId:action.actorId,evidenceQuarter:report.quarter,publishedQuarter:state.quarter,occurrence});
 }
 return {...state,newsArchive:{version:1,records:[...records.values()].filter(r=>r.publishedQuarter>state.quarter-NEWS_RETENTION_QUARTERS).sort(compareNews).slice(-NEWS_RECORD_LIMIT)}};
}
