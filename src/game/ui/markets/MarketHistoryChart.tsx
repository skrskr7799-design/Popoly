import {gameText} from '../../../i18n/game';
import {formatQuarter} from '../format';
import './market-history.css';

type Point={quarter:number;value:number};
export function MarketHistoryChart({title,points,format,testId='market-history-chart',footer}:{title:string;points:Point[];format:(value:number)=>string;testId?:string;footer?:string}){
 const data=points.slice(-8);
 if(!data.length)return null;
 const min=Math.min(...data.map(p=>p.value)),max=Math.max(...data.map(p=>p.value));
 const first=data[0]!,last=data.at(-1)!;
 const span=last.quarter-first.quarter;
 const x=(q:number)=>span?24+(q-first.quarter)/span*312:180;
 const y=(v:number)=>max===min?66:16+(max-v)/(max-min)*100;
 const path=data.map((p,i)=>(i?'L':'M')+x(p.quarter)+' '+y(p.value)).join(' ');
 return <figure className="pop-market-history" data-testid={testId}>
 <figcaption><div><small>{gameText(title)}</small><strong>{format(last.value)}</strong></div><span>{formatQuarter(last.quarter)}</span></figcaption>
 <div className="pop-history-plot"><div className="pop-history-axis"><span>{format(max)}</span><span>{format(min)}</span></div><svg viewBox="0 0 360 132" role="img" aria-label={gameText(title)+' · '+data.map(p=>formatQuarter(p.quarter)+': '+format(p.value)).join('; ')}>
 {[16,66,116].map(v=><path key={v} d={'M24 '+v+'H336'} stroke="#34485b" strokeDasharray="3 4" fill="none"/>)}
 {data.length>1&&<path d={path} stroke="#49b9aa" strokeWidth="2.5" strokeLinejoin="round" fill="none"/>}
 {data.map(p=><circle key={p.quarter} cx={x(p.quarter)} cy={y(p.value)} r="3.5" fill="#e8ca94"><title>{formatQuarter(p.quarter)}: {format(p.value)}</title></circle>)}
 </svg></div>
 <div className="pop-history-dates"><span>{formatQuarter(first.quarter)}</span>{span>0&&<span>{formatQuarter(last.quarter)}</span>}</div>
 <small>{gameText(footer??(data.length===1?'One observed quarter; no trend yet.':'Recorded quarterly quotes · local scale'))}</small>
 </figure>;
}
