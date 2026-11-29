import {useWorkspaceFocus,WorkspaceFocusToggle} from '../shell/WorkspaceFocus';
import type {ReactNode} from 'react';
import {ArrowDownRight,Building2,ChartPie,Cpu,Handshake,Landmark,Users,Wallet} from 'lucide-react';
import {gameText} from '../../../i18n/game';
import {SceneArt} from '../../art/SceneArt';
import type {ArtId} from '../../art/assets';
import type {GameState} from '../../domain/types';
import type {QuarterReport} from '../../systems/quarterReport';
import {groupPortfolio} from '../../systems/corporateGroup';
import {formatMillions,formatPercent,formatQuarter} from '../format';
import './empire-workspace.css';

const sections=[
 {id:'empire-structure',label:'Group structure',art:'headquarters',icon:Building2},
 {id:'empire-ownership',label:'Ownership & control',art:'financial-center',icon:ChartPie},
 {id:'empire-board',label:'Board & executives',art:'boardroom',icon:Users},
 {id:'empire-assets',label:'Operating assets',art:'nodeworks-datacenter',icon:Cpu},
 {id:'empire-acquisitions',label:'Mergers & acquisitions',art:'industrial-complex',icon:Landmark},
 {id:'empire-commercial',label:'Customer contracts',art:'negotiations',icon:Handshake},
 {id:'empire-treasury',label:'Treasury & credit',art:'financial-center',icon:Wallet}
] as const;
type SectionId=(typeof sections)[number]['id'];
export function EmpireHeader({state,report}:{state:GameState;report:QuarterReport}){
 const scope=useWorkspaceFocus();
 const portfolio=groupPortfolio(state,report);
 const holding=state.organizations.find(o=>o.id===state.holding.organizationId);
 const node=state.operatingCompanies.find(c=>c.organizationId==='nodeworks');
 const votes=state.ownership.find(o=>o.companyId==='nodeworks'&&o.ownerId===state.holding.organizationId)?.votingShares??0;
 const controlled=portfolio.companies.filter(c=>c.controlled);
 return <><section className="pop-empire-hero" data-testid="empire-hero"><SceneArt id="headquarters" priority/><div className="pop-empire-hero-copy"><span>{gameText('CORPORATE EMPIRE')} · {formatQuarter(state.quarter)}</span><h2>{holding?.name??'Meridian Group'}</h2><p>{gameText('Direct capital, govern the group and build industrial power through controlled enterprises.')}</p><small>{gameText('Separate balance sheets')}</small></div><div className="pop-empire-hero-metrics">
 {[
 ['Holding cash',formatMillions(portfolio.holdingCashCents)],
 ['Controlled companies',String(portfolio.controlledCount)],
 ['NodeWorks voting rights',node?formatPercent(votes/node.issuedShares,2):'—'],
 ['Consolidated cash — not pooled',formatMillions(portfolio.consolidatedCashCents)]
 ].map(([label,value])=><div key={label}><small>{gameText(label!)}</small><strong>{value}</strong></div>)}
 </div></section>
 <section className="pop-empire-control" data-testid="empire-control-map" aria-label={gameText('Corporate control map')}>
  <div className="pop-empire-parent"><Building2 size={22}/><div><small>{gameText('HOLDING COMPANY')}</small><strong>{holding?.name??'Meridian Group'}</strong></div></div>
  <div className="pop-empire-branches">{portfolio.companies.map(c=><button type="button" key={c.id} data-testid={'empire-link-'+c.id} data-controlled={c.controlled} onClick={()=>scope.jump(c.id==='nodeworks'?'empire-ownership':'empire-acquisitions')}><span>{c.name}</span><strong>{formatPercent(c.votingShare,2)}</strong><small>{gameText(c.controlled?'Controlled':'Independent')} · {gameText('Voting rights')}</small></button>)}</div>
  {!controlled.length&&<p>{gameText('No controlled operating companies')}</p>}
  <small>{gameText('Voting control follows the share register; cash remains legally separate.')}</small>
 </section>
 <nav className="pop-empire-nav" id="empire-navigation" tabIndex={-1} aria-label={gameText('Corporate sections')}>{sections.map(({id,label,icon:Icon})=><button type="button" key={id} data-testid={'jump-'+id} data-active={scope.focused&&scope.active===id} onClick={()=>scope.jump(id)}><Icon size={17}/><span>{gameText(label)}</span><ArrowDownRight size={13}/></button>)}<WorkspaceFocusToggle/></nav></>;
}
export function EmpireSection({id,description,empty,children}:{id:SectionId;description:string;empty?:boolean;children:ReactNode}){
 const scope=useWorkspaceFocus();
 const section=sections.find(s=>s.id===id)!;
 return <section className="pop-empire-section" id={id} tabIndex={-1} hidden={scope.focused&&scope.active!==id} data-testid={'empire-section-'+id}><header className={'pop-empire-banner'+(id==='empire-board'&&!empty?' pop-empire-banner-compact':'')}>{(id!=='empire-board'||empty)&&<SceneArt id={section.art as ArtId}/>}<div><span>{gameText('CORPORATE EMPIRE')}</span><h2>{gameText(section.label)}</h2><p>{gameText(description)}</p></div></header>
 {empty&&<p className="pop-empire-empty">{gameText('This opportunity is not yet available in the campaign.')}</p>}
 <div className="pop-empire-content">{children}</div><button type="button" className="pop-quiet-button pop-empire-return" onClick={()=>scope.jump(scope.navId)}>{gameText('Return to corporate sections')}</button></section>;
}
