import {ArrowUpRight,AlertTriangle,Clock3,RadioTower,Building2} from 'lucide-react';
import {gameText} from '../../../i18n/game';
import type {GameState} from '../../domain/types';
import type {QuarterReport} from '../../systems/quarterReport';
import type {ExecutiveView} from '../ExecutivePlanReview';
import {getExecutiveCrises} from '../../systems/executiveCrises';
import {getRenewalOpportunities} from '../../systems/renewalOpportunities';
import {pendingSupplyEvents} from '../../systems/worldEvents';
import {getProcurementQuotes} from '../../systems/procurementMarket';
import {formatMoney,formatQuarter} from '../format';

export function ExecutiveRail({state,report,onNavigate}:{state:GameState;report:QuarterReport;onNavigate:(view:ExecutiveView,target?:string)=>void}){
 const crises=getExecutiveCrises(state,report),renewals=getRenewalOpportunities(state).filter(r=>r.companyId==='nodeworks');
 const shipments=pendingSupplyEvents(state).length,quotes=getProcurementQuotes(state).length;
 const projects=state.projects.filter(p=>p.remainingQuarters>0).length;
 return <aside className="pop-hq-rail" data-testid="executive-rail">
 <header><span className="pop-eyebrow">{gameText('EXECUTIVE ALERTS')}</span><h3>{gameText('Decisions requiring attention')}</h3><small>{formatQuarter(state.quarter)}</small></header>
 {crises.slice(0,3).map(c=><button type="button" className="pop-hq-alert" key={c.id} data-severity={c.severity} onClick={()=>onNavigate(c.target==='finance'?'corporation':'strategy',c.target==='finance'?'finance':undefined)}><AlertTriangle size={17}/><span><strong>{gameText(c.id==='liquidity'?'Liquidity under pressure':c.id==='service'?'Contracted service shortfall':'Scarce firm power')}</strong><small>{c.unit==='cents'?formatMoney(c.amount):c.amount.toFixed(1)+' MW'}</small></span><ArrowUpRight size={13}/></button>)}
 <button type="button" onClick={()=>onNavigate('corporation','commercial-portfolio')}><Clock3 size={17}/><span><strong>{gameText('Renewal window')}</strong><small>{renewals.length} · {gameText('Customer contracts')}</small></span><ArrowUpRight size={13}/></button>
 <button type="button" onClick={()=>onNavigate('events','world-decisions')}><RadioTower size={17}/><span><strong>{gameText('World events')}</strong><small>{shipments} · {gameText('Supply disruptions')} / {quotes} · {gameText('Supplier offers')}</small></span><ArrowUpRight size={13}/></button>
 <button type="button" onClick={()=>onNavigate('strategy')}><Building2 size={17}/><span><strong>{gameText('ONGOING PROJECTS')}</strong><small>{projects} · {gameText('Review priorities')}</small></span><ArrowUpRight size={13}/></button>
 </aside>;
}
