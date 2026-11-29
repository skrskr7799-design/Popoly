import {useWorkspaceFocus,WorkspaceFocusToggle} from '../shell/WorkspaceFocus';
import type {ReactNode} from 'react';
import {ArrowDownRight,ChartNoAxesCombined,Cpu,Globe2,Landmark,RadioTower,ShieldCheck,Users,Zap} from 'lucide-react';
import {gameText} from '../../../i18n/game';
import {SceneArt} from '../../art/SceneArt';
import type {ArtId} from '../../art/assets';
import type {GameState} from '../../domain/types';
import {formatMoney,formatQuarter,formatUnitPrice} from '../format';
import './market-terminal.css';

export const marketSections=[
 {id:'market-capital',label:'Capital & equity',art:'financial-center',icon:Landmark},
 {id:'market-energy',label:'Energy & infrastructure',art:'energy-infrastructure',icon:Zap},
 {id:'market-industry',label:'Industry & technology',art:'research-lab',icon:Cpu},
 {id:'market-institutions',label:'Institutions & influence',art:'boardroom',icon:ShieldCheck},
 {id:'market-intelligence',label:'Intelligence & relationships',art:'intelligence-center',icon:Users},
 {id:'market-developments',label:'Market developments',art:'strategic-center',icon:RadioTower},
] as const;
type MarketSectionId=(typeof marketSections)[number]['id'];
export function MarketTerminalHeader({state}:{state:GameState}){
 const scope=useWorkspaceFocus();
 const m=state.regionalMarkets[0],q=state.capitalMarket?.quotes.at(-1),r=state.resourceEconomy?.quotes.at(-1);
 const tiles=[
  {label:'Reference energy price',value:m?formatMoney(m.referenceEnergyPriceCentsPerMWh):'—',unit:'USD / MWh',icon:Zap},
  {label:'Firm power headroom',value:m?m.immediateFirmPowerHeadroomMW.toFixed(2):'—',unit:'MW',icon:Globe2},
  {label:'Equipment delivery pool',value:m?m.equipmentDeliveryPoolMWEquivalentPerQuarter.toFixed(1):'—',unit:'MW-eq',icon:Cpu},
  {label:'Vela reference share price',value:q?formatUnitPrice(q.referenceCents):'—',unit:q?formatQuarter(q.quarter):gameText('Not yet available'),icon:ChartNoAxesCombined},
  {label:'Equipment quote price index',value:r?(r.unitPriceIndexBps/100).toFixed(1)+'%':'—',unit:r?formatQuarter(r.quarter):gameText('Not yet available'),icon:Landmark},
 ];
 return <><section className="pop-terminal-hero" data-testid="market-terminal"><SceneArt id="global-markets" priority/><div><span className="pop-eyebrow">{gameText('REGIONAL MARKET INTELLIGENCE')} · {formatQuarter(state.quarter)}</span><h2>{gameText('Market terminal')}</h2><p>{gameText('Capital, energy, technology and institutional access shape your competitive position.')}</p><small>{gameText(m?.name??'Market data unavailable')}</small></div></section>
 <div className="pop-terminal-ticker" aria-label={gameText('Current market indicators')}>{tiles.map(({label,value,unit,icon:Icon})=><article key={label}><Icon size={18}/><div><small>{gameText(label)}</small><strong>{value}</strong><span>{unit}</span></div></article>)}</div>
 <nav className="pop-terminal-nav" id="market-section-navigation" tabIndex={-1} aria-label={gameText('Market sections')}>{marketSections.map(({id,label,icon:Icon})=><button type="button" key={id} data-testid={'jump-'+id} data-active={scope.focused&&scope.active===id} onClick={()=>scope.jump(id)}><Icon size={16}/><span>{gameText(label)}</span><ArrowDownRight size={13}/></button>)}<WorkspaceFocusToggle/></nav></>;
}
export function MarketSection({id,children,description,empty}:{id:MarketSectionId;children:ReactNode;description:string;empty?:boolean}){
 const scope=useWorkspaceFocus();
 const meta=marketSections.find(s=>s.id===id)!;
 return <section className="pop-terminal-section" id={id} tabIndex={-1} hidden={scope.focused&&scope.active!==id} data-testid={'terminal-section-'+id}><div className="pop-terminal-section-banner"><SceneArt id={meta.art as ArtId}/><div><span className="pop-eyebrow">{gameText('MARKET TERMINAL')}</span><h2>{gameText(meta.label)}</h2><p>{gameText(description)}</p></div></div>{empty?<p className="pop-terminal-empty">{gameText('No active transactions in this section yet. New opportunities appear as the campaign develops.')}</p>:null}<div className="pop-terminal-panels">{children}</div><button type="button" className="pop-quiet-button pop-terminal-return" onClick={()=>scope.jump(scope.navId)}>{gameText("Return to market sections")}</button></section>;
}
