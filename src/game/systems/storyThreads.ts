import type {GameState} from '../domain/types';
import type {DilemmaRecord} from './dilemmas';

/** The original ledgers are the persistent source of truth. No new invented
 * stages or historical snapshots, and no seeded outcome queries. */
export function storyThreads(state:GameState){
 if(state.narrativeVersion!==1)return [];
 const history=(state.dilemmaHistory??[]).filter(r=>r.quarter<state.quarter);
 const children=new Map<string,DilemmaRecord[]>();
 for(const r of history)if(r.parentEventId){
  const list=children.get(r.parentEventId)??[];list.push(r);children.set(r.parentEventId,list);
 }
 return history.filter(r=>!r.parentEventId&&['substation-outage','exclusive-offer','quanta-offer','equipment-window'].includes(r.family)).map(root=>{
  const events=[root];
  for(let i=0;i<events.length;i++)for(const child of children.get(events[i]!.eventId)??[])if(child.quarter>events[i]!.quarter)events.push(child);
  events.sort((a,b)=>a.quarter-b.quarter||a.eventId.localeCompare(b.eventId));
  const last=events.at(-1)!;
  const project=root.family==='quanta-offer'&&['pilot','full'].includes(root.choiceId)?state.quantaProjects?.find(p=>p.id==='quanta-q'+root.quarter&&p.startedQuarter===root.quarter&&p.mode===root.choiceId):undefined;
  const order=root.family==='equipment-window'&&root.choiceId==='reserve'?state.equipmentOrders.find(o=>o.id==='nodeworks-equipment-q'+root.quarter&&o.placedQuarter===root.quarter&&o.buyerId==='nodeworks'):undefined;
  const offer=root.family==='exclusive-offer'&&last.exclusiveDecision?.outcome==='counter-issued'&&state.exclusiveOffer?.quarter===last.quarter+1?state.exclusiveOffer:undefined;
  const observations=events.flatMap(r=>{
   const close=state.campaignIdentity?.quarters.find(q=>q.quarter===r.quarter&&q.eventId===r.eventId);
   return close?[{eventId:r.eventId,quarter:r.quarter,deliveredMW:close.deliveredMW,serviceCreditCents:close.serviceCreditCents}]:[];
  });
  return {id:root.eventId,events,observations,...(project?{project}:{}),...(order?{order}:{}),...(offer?{offer}:{}),lastQuarter:last.quarter};
 }).sort((a,b)=>b.lastQuarter-a.lastQuarter||a.id.localeCompare(b.id));
}
