import {MarketHistoryChart} from '../markets/MarketHistoryChart';
import {ExecutiveRail} from './ExecutiveRail';
import {useState} from 'react';
import {ArrowUpRight,Building2,Globe2,Landmark,RadioTower,ShieldCheck,TrendingUp,Zap,Cpu} from 'lucide-react';
import {gameText} from '../../../i18n/game';
import type {GameState} from '../../domain/types';
import type {QuarterReport} from '../../systems/quarterReport';
import {formatMillions,formatPercent,formatQuarter,formatMoney} from '../format';
import {SceneArt} from '../../art/SceneArt';
import {RegionalCommandMap} from '../RegionalCommandMap';
import type {ExecutiveView} from '../ExecutivePlanReview';
import './command-workspace.css';

type Node='nodeworks'|'grid'|'equipment'|'asterion'|'kestrel'|'demand';
const nodes:{id:Node;label:string;caption:string}[]=[
 {id:'nodeworks',label:'NodeWorks',caption:'Operating infrastructure'},
 {id:'grid',label:'Solara Grid',caption:'Regional power'},
 {id:'equipment',label:'Silicon Vein',caption:'Equipment supply'},
 {id:'asterion',label:'Asterion AI',caption:'Customer contracts'},
 {id:'kestrel',label:'Kestrel Compute',caption:'Competitor watch'},
 {id:'demand',label:'Regional market',caption:'Market intelligence'},
];
type Props={state:GameState;report:QuarterReport;completedQuarters:number;openingQuarters:number;closed:boolean;onNavigate:(view:ExecutiveView,target?:string)=>void};
export function CommandWorkspace({state,report,completedQuarters,openingQuarters,closed,onNavigate}:Props){
 const [selected,setSelected]=useState<Node>('nodeworks');
 const [mode,setMode]=useState<'headquarters'|'network'>('headquarters');
 const market=state.regionalMarkets[0],company=state.operatingCompanies.find(c=>c.organizationId==='nodeworks');
 const operations=report.companies.find(c=>c.companyId==='nodeworks')?.operations;
 const holdingCash=state.organizations.find(o=>o.id===state.holding.organizationId)?.cashCents??0;
 const companyCash=state.organizations.find(o=>o.id==='nodeworks')?.cashCents??0;
 const reputation=state.organizations.find(o=>o.id==='nodeworks')?.reputation;
 const debt=(id:string)=>state.debts.filter(d=>d.borrowerId===id).reduce((n,d)=>n+d.principalCents,0);
 const signals=state.playerIntelligence.filter(e=>e.subjectId==='kestrel-compute');
 const contracts=company?.contracts.filter(c=>c.customerId==='asterion-ai'&&c.flexibility==='contracted')??[];
 const mw=(value:number|undefined)=>value===undefined?'—':value.toFixed(1)+' MW';
 const detail:Record<Node,{label:string;value:string;description:string;view:ExecutiveView;target?:string}>={
  nodeworks:{label:'Effective capacity',value:mw(operations?.effectiveCapacityMW),description:'Operating infrastructure',view:'corporation'},
  grid:{label:'Firm power headroom',value:mw(market?.immediateFirmPowerHeadroomMW),description:'Regional power',view:'markets'},
  equipment:{label:'Equipment delivery pool',value:market?market.equipmentDeliveryPoolMWEquivalentPerQuarter.toFixed(1)+' MW-eq':'—',description:'Equipment supply',view:'events',target:'procurement-market'},
  asterion:{label:'Contracted workload',value:mw(contracts.reduce((n,c)=>n+c.workloadMW,0)),description:'Customer contracts',view:'corporation',target:'commercial-portfolio'},
  kestrel:{label:'Intelligence signals',value:String(signals.length),description:'Only observed and estimated information',view:'markets'},
  demand:{label:'Reference energy price',value:market?formatMoney(market.referenceEnergyPriceCentsPerMWh)+' / MWh':'—',description:'Market intelligence',view:'markets'},
 };
 const current=detail[selected];
 const tiles:{art:'nodeworks-datacenter'|'global-markets'|'research-lab'|'negotiations'|'intelligence-center'|'financial-center';label:string;view:ExecutiveView;target?:string}[]=[
  {art:'nodeworks-datacenter',label:'Corporation',view:'corporation'},
  {art:'global-markets',label:'Markets & intel',view:'markets'},
  {art:'research-lab',label:'Quarter strategy',view:'strategy'},
  {art:'negotiations',label:'Customer contracts',view:'corporation',target:'commercial-portfolio'},
  {art:'intelligence-center',label:'Character dossiers',view:'markets',target:'character-dossiers'},
  {art:'financial-center',label:'Financial position',view:'corporation',target:'finance'},
 ];
 return <div className="pop-hq-workspace" data-testid="headquarters-workspace" data-mode={mode}>
  <div className="pop-hq-mode" role="group" aria-label={gameText("Command workspace")}><button type="button" data-testid="command-mode-hq" aria-pressed={mode==='headquarters'} onClick={()=>setMode('headquarters')}><Building2 size={16}/>{gameText('Headquarters')}</button><button type="button" data-testid="command-mode-network" aria-pressed={mode==='network'} onClick={()=>setMode('network')}><Globe2 size={16}/>{gameText('Regional command network')}</button></div>
  <div className="pop-hq-front" hidden={mode==='network'}><section className="pop-hq-hero" hidden={mode==='network'}>
   <SceneArt id="headquarters" priority/>
   <div className="pop-hq-hero-shade"/>
   <div className="pop-hq-hero-copy"><span className="pop-eyebrow">{gameText('MERIDIAN GROUP / EXECUTIVE OFFICE')}</span><h2>{gameText('Headquarters')}</h2><p>{gameText('Monitor the world, make decisions and advance the quarter when ready.')}</p><span className="pop-hq-location"><i className="pop-live-dot"/> {gameText(closed?'CAMPAIGN CONCLUDED':'LIVE CAMPAIGN')} · {gameText('North Region')} · {formatQuarter(state.quarter)}</span></div>
   <div className="pop-hq-opening"><span>{gameText('CAMPAIGN PROGRESS')}</span><strong>{Math.min(completedQuarters,openingQuarters)} / {openingQuarters}</strong><div className="pop-progress"><i style={{width:Math.min(100,completedQuarters/openingQuarters*100)+'%'}}/></div><small>{completedQuarters>=openingQuarters?gameText('Opening complete · Continue freely'):gameText('The first eight quarters')}</small></div>
  </section><ExecutiveRail state={state} report={report} onNavigate={onNavigate}/></div>
  <section className="pop-hq-metrics" id="group-overview" aria-label={gameText('Corporate position')}>
   {[
    {label:'MERIDIAN · CASH',value:formatMillions(holdingCash),icon:Landmark,note:gameText('Debt')+' '+formatMillions(debt(state.holding.organizationId))},
    {label:'NODEWORKS · CASH',value:formatMillions(companyCash),icon:Building2,note:gameText('Debt')+' '+formatMillions(debt('nodeworks'))},
    {label:'EFFECTIVE CAPACITY',value:mw(operations?.effectiveCapacityMW),icon:Cpu,note:gameText('Delivered')+' '+mw(operations?.deliveredWorkloadMW)},
    {label:'RELIABILITY',value:company?formatPercent(company.capacity.reliability,2):'—',icon:ShieldCheck,note:gameText('Utilization')+' '+(operations&&operations.effectiveCapacityMW>0?formatPercent(operations.deliveredWorkloadMW/operations.effectiveCapacityMW):'—')},
    {label:'Institutional access',value:state.holding.institutionalAccess+'/100',icon:TrendingUp,note:''},
    {label:'Reputation',value:reputation===undefined?'—':reputation+'/100',icon:Globe2,note:''},
   ].map(({label,value,icon:Icon,note})=><article key={label}><Icon size={21}/><div><span>{gameText(label)}</span><strong>{value}</strong>{note&&<small>{note}</small>}</div></article>)}
  </section>
  {mode==='headquarters'&&<section className="pop-hq-financial" data-testid="hq-financial-readout"><div className="pop-hq-financial-current"><span className="pop-eyebrow">{gameText('CURRENT QUARTER ESTIMATE')}</span><h3>NodeWorks</h3><div><small>{gameText('Quarterly revenue')}</small><strong>{operations?formatMillions(operations.revenueCents):'—'}</strong></div><div><small>{gameText('Operating cash contribution')}</small><strong>{operations?formatMillions(operations.operatingCashContributionCents):'—'}</strong></div></div><div className="pop-hq-financial-history">{state.campaignIdentity?.quarters.length?<MarketHistoryChart title="Recorded NodeWorks revenue" points={state.campaignIdentity.quarters.map(q=>({quarter:q.quarter,value:q.revenueCents}))} format={formatMillions} testId="hq-revenue-history" footer="Completed quarters · local scale"/>:<div className="pop-hq-history-empty"><strong>{gameText('Recorded NodeWorks revenue')}</strong><p>{gameText('No completed quarters recorded yet.')}</p></div>}</div></section>}
  <section className="pop-hq-network" data-testid="regional-workspace">
   <div className="pop-hq-network-title"><SceneArt id="strategic-center"/><div><span className="pop-eyebrow">{gameText('STRATEGIC POSITION')}</span><h3><Globe2 size={21}/>{gameText('Regional command network')}</h3><p>{gameText('SCHEMATIC VIEW · NOT TO SCALE')}</p></div></div>
   <div className="pop-hq-network-body">
    <div className="pop-hq-map"><RegionalCommandMap market={market} company={company} selectedNode={selected} onSelect={setSelected}/><div className="pop-hq-map-legend"><span><i/>{gameText('Operating infrastructure')}</span><span><i/>{gameText('Regional dependencies')}</span></div></div>
    <aside className="pop-hq-node-inspector">
     <div className="pop-hq-node-list" role="group" aria-label={gameText('Regional entities')}>{nodes.map(n=><button key={n.id} type="button" data-testid={'map-node-'+n.id} aria-pressed={selected===n.id} onClick={()=>setSelected(n.id)}><span>{gameText(n.label)}</span><small>{gameText(n.caption)}</small></button>)}</div>
     <div className="pop-hq-node-detail" data-testid="regional-node-detail" aria-live="polite"><span>{gameText(current.label)}</span><strong>{current.value}</strong><p>{gameText(current.description)}</p><button type="button" className="pop-secondary-button" onClick={()=>onNavigate(current.view,current.target)}>{gameText('Open details')}<ArrowUpRight size={15}/></button></div>
    </aside>
   </div>
  </section>
  <section className="pop-hq-destinations" aria-label={gameText('Strategic destinations')}>{tiles.map(t=><button type="button" key={t.art} onClick={()=>onNavigate(t.view,t.target)}><SceneArt id={t.art} sizes="(max-width: 520px) 48vw, (max-width: 1250px) 30vw, 200px"/><span>{gameText(t.label)}<ArrowUpRight size={17}/></span></button>)}</section>
  <div className="pop-hq-quicklinks"><button className="pop-secondary-button" type="button" onClick={()=>onNavigate('events')}><RadioTower size={15}/>{gameText('World events')}</button><button className="pop-secondary-button" type="button" onClick={()=>onNavigate('strategy')}><Zap size={15}/>{gameText('Review priorities')}</button></div>
 </div>;
}
