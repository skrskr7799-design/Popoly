import type {GameState} from '../domain/types';
import {riskTerms} from './projectRisk';
import {QUANTA_TERMS} from './quantaForge';

export type ForecastKind='renewal-window'|'contract-expiry'|'shipment-arrival'|'project-checkpoint'|'quanta-checkpoint'|'grid-watch';
export interface WorldForecast{
 id:string;kind:ForecastKind;subjectId:string;sourceId:string;evidenceQuarter:number;fromQuarter:number;toQuarter:number;
 confidence:'scheduled'|'conditional'|'watch';riskPercent?:number;reserveCents?:number;workloadMW?:number;
}
/** Read-only projection of currently visible commitments and authored risk
 * terms. Never call a seeded outcome function, advance the engine or inspect
 * private actor state. Scheduled dates are targets, not assured outcomes. */
export function worldForecasts(s:GameState):WorldForecast[]{
 if(s.narrativeVersion!==1)return [];
 const q=s.quarter,company=s.operatingCompanies.find(c=>c.organizationId==='nodeworks');
 if(!company||company.status==='liquidated')return [];
 const rows:WorldForecast[]=[];
 const add=(kind:ForecastKind,subjectId:string,sourceId:string,evidenceQuarter:number,fromQuarter:number,toQuarter:number,confidence:WorldForecast['confidence'],extra:Pick<WorldForecast,'riskPercent'|'reserveCents'|'workloadMW'>={})=>{
  if(evidenceQuarter>q||fromQuarter<q||toQuarter>q+2||fromQuarter>toQuarter)return;
  rows.push({id:kind+':'+subjectId+':'+fromQuarter,kind,subjectId,sourceId,evidenceQuarter,fromQuarter,toQuarter,confidence,...extra});
 };
 for(const c of company.contracts){
  if(c.flexibility!=='contracted'||c.termEndQuarter===undefined)continue;
  const notice=c.termEndQuarter-(c.renewalNoticeQuarters??0);
  if(notice>q)add('renewal-window',c.id,c.customerId,q,notice,notice,'scheduled',{workloadMW:c.workloadMW});
  add('contract-expiry',c.id,c.customerId,q,c.termEndQuarter,c.termEndQuarter,'scheduled',{workloadMW:c.workloadMW});
 }
 for(const o of s.equipmentOrders){
  if(o.buyerId!=='nodeworks'||o.status!=='reserved')continue;
  const due=o.disruption?.arrivalQuarter??o.deliveryQuarter;
  add('shipment-arrival',o.id,'silicon-vein',o.disruption?.announcedQuarter??o.placedQuarter,due,due,'scheduled',{workloadMW:o.quantityMWEquivalent});
 }
 for(const p of s.projects){
  const terms=riskTerms(p.initiativeId);
  if(p.risk?.status==='pending'&&terms)add('project-checkpoint',p.id,p.initiativeId,p.startedQuarter,p.startedQuarter+1,p.startedQuarter+1,'conditional',{riskPercent:terms.probability,reserveCents:terms.mitigationCents});
 }
 for(const p of s.quantaProjects??[]){
  if(p.status==='ordered')add('quanta-checkpoint',p.id,'quanta-forge',p.startedQuarter,p.startedQuarter+1,p.startedQuarter+1,'conditional',{riskPercent:QUANTA_TERMS[p.mode].riskPercent,reserveCents:QUANTA_TERMS[p.mode].recoveryCostCents});
 }
 const market=s.regionalMarkets[0];
 if(market&&market.availablePowerMW>0&&market.committedPowerMW/market.availablePowerMW>=.9)add('grid-watch','regional-grid','solara-grid',q,q+1,q+2,'watch');
 return rows.sort((a,b)=>a.fromQuarter-b.fromQuarter||a.id.localeCompare(b.id));
}
