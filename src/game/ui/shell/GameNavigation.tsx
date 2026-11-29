import {SceneArt} from '../../art/SceneArt';
import {Activity,Building2,Globe2,RadioTower,Radar,ListChecks} from 'lucide-react';
import {gameText} from '../../../i18n/game';
import type {ExecutiveView} from '../ExecutivePlanReview';

export const gameNavigation=[
 {id:'command',title:'Command center',short:'HQ',icon:Activity},
 {id:'corporation',title:'Corporation',short:'Group',icon:Building2},
 {id:'markets',title:'Markets & intel',short:'Markets',icon:Globe2},
 {id:'events',title:'World events',short:'Events',icon:RadioTower},
 {id:'strategy',title:'Quarter strategy',short:'Strategy',icon:Radar},
 {id:'review',title:'Turn briefing',short:'Turn',icon:ListChecks},
] as const;
type Props={view:ExecutiveView;locked:boolean;eventCount:number;orderCount:number;onNavigate:(view:ExecutiveView)=>void};
export function PopolyMark(){
 return <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" className="pop-brand-symbol">
  <path fill="#E8CA94" d="M24 3 43 14 25 25 6 14Z"/>
  <path fill="#A98246" d="M6 17 22 27 22 45 6 35Z"/>
  <path fill="#C5A36B" d="M26 28 43 18 43 26 26 36Z"/>
  <path fill="#76552C" d="M26 39 43 29 43 35 26 45Z"/>
  <path fill="#F4DFB0" d="M24 3 24 20 6 14Z"/>
 </svg>;
}
export function GameNavigation({view,locked,eventCount,orderCount,onNavigate,mobile=false}:Props&{mobile?:boolean}){
 return <nav className={mobile?'pop-mobile-nav':'pop-side-nav'} aria-label={gameText('Game navigation')}>
  {!mobile&&<span className="pop-nav-label">{gameText('STRATEGIC OFFICE')}</span>}
  {gameNavigation.map(({id,title,short,icon:Icon})=>{
   const count=id==='events'?eventCount:id==='review'?orderCount:0;
   return <button type="button" key={id} className={`${mobile?'pop-mobile-item':'pop-nav-item'} ${view===id?'active':''}`} aria-label={gameText(title)} aria-current={view===id?'page':undefined} data-testid={`${mobile?'mobile-':''}nav-${id}`} disabled={locked&&id!=='review'} onClick={()=>onNavigate(id)}><Icon size={18}/><span>{gameText(mobile?short:title)}</span>{count>0&&<b className="pop-nav-count">{count}</b>}</button>;
  })}
 </nav>;
}
export function GameSidebar(props:Props&{closed:boolean;version:string;onRestart:()=>void}){
 return <aside className="pop-sidebar"><div className="pop-brand"><div className="pop-brand-mark"><PopolyMark/></div><div><strong>Popoly</strong><small>TECH DOMINION</small></div></div>
 <div className="pop-campaign-tag"><span className="pop-live-dot"/>{gameText(props.closed?'CAMPAIGN CONCLUDED':'LIVE CAMPAIGN')}</div>
 <GameNavigation {...props}/>
 <div className="pop-sidebar-architecture pop-sidebar-scene" aria-hidden="true"><SceneArt id="financial-center" sizes="208px"/></div>
 <div className="pop-sidebar-bottom"><span>{gameText('THE COMPUTE BOTTLENECK')}</span><small>{gameText('Simulation version')} {props.version}</small><button type="button" className="pop-quiet-button" onClick={props.onRestart}>{gameText('Restart campaign')}</button></div>
 </aside>;
}
