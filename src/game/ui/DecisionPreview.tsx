import {useGameLocale} from '../../i18n/game';
import {formatMW,formatMoney,formatEquipment,formatQuarter,formatPercent,formatTerm} from './format';
import type {DecisionPreview as Preview} from '../systems/dilemmaPreview';

const labels={
 duration:['Repair forecast','Прогноз ремонта'],
 reserve:['Available emergency reserve','Доступный аварийный резерв'],
 rented:['Reserved emergency power','Арендуемая мощность'],
 contracted:['Contracted workload','Контрактная нагрузка'],
 flexible:['Flexible workload','Гибкая нагрузка'],
 cost:['Rental cost range','Диапазон расходов на аренду'],
 title:['Static decision estimate','Статическая оценка решения'],
 delivery:['Delivered workload','Обслуженная нагрузка'],
 delta:['Operating contribution change incl. decision cost','Изменение операционного потока с учётом цены решения'],
 credits:['Service credits','Компенсации по SLA'],
 shortfall:['Contracted workload shortfall','Недопоставка по обязательным контрактам'],
 reliability:['Current physical reliability','Текущая физическая надёжность'],
 target:['Required reliability','Требуемая надёжность'],
 gross:['Gross contract revenue','Валовая выручка по контракту'],
 net:['Net revenue change','Изменение чистой выручки по контракту'],
 price:['Binding / current price','Цена предложения / текущая цена'],
 priority:['Priority workload ceiling','Предельная приоритетная нагрузка'],
 term:['Term','Срок'],
 quantity:['Equipment on delivery','Оборудование при поставке'],
 date:['Delivery quarter','Квартал поставки'],
 risk:['Milestone failure risk','Риск провала этапа'],
 salvage:['Partial delivery if salvaged','Частичная поставка при компромиссе'],
 recovery:['Additional rework cost','Дополнительная цена доработки'],
 note:['Uses current known conditions; excludes future changes and is not a guaranteed outcome.','При текущих известных условиях; будущие изменения не учитываются. Результат не гарантирован.'],
} as const;

export function DecisionPreview({preview}:{preview:Preview}){
 const locale=useGameLocale(), t=(key:keyof typeof labels)=>labels[key][locale==='ru'?1:0];
 const signed=(value:number)=>(value>0?'+':value<0?'−':'')+formatMoney(Math.abs(value));
 let rows:[keyof typeof labels,string][];
 switch(preview.kind){
 case 'outage': rows=[['duration',locale==='ru'?'2–6 недель':'2–6 weeks'],['reserve',formatMW(preview.reserveAvailableMW)],['rented',formatMW(preview.reservedMW,2)],['contracted',formatMW(preview.contractedMW,2)],['flexible',formatMW(preview.flexibleMW,2)],['reliability',formatPercent(preview.reliability,2)],['cost',formatMoney(preview.minCostCents)+' – '+formatMoney(preview.maxCostCents)],['delivery',formatMW(preview.minDeliveredMW,2)+' – '+formatMW(preview.maxDeliveredMW,2)],['credits',formatMoney(preview.minCreditsCents)+' – '+formatMoney(preview.maxCreditsCents)],['shortfall',formatMW(preview.minShortfallMW,2)+' – '+formatMW(preview.maxShortfallMW,2)],['delta',signed(preview.minContributionCents)+' – '+signed(preview.maxContributionCents)]];break;
 case 'operations': rows=[['delivery',formatMW(preview.deliveredMW,2)],['delta',signed(preview.contributionDeltaCents)],['credits',formatMoney(preview.creditsCents)],['shortfall',formatMW(preview.contractedShortfallMW,2)]];break;
 case 'sla': rows=[['delivery',formatMW(preview.deliveredMW,2)],['reliability',formatPercent(preview.reliability,2)],['target',formatPercent(preview.target,2)],['gross',formatMoney(preview.grossCents)],['credits',formatMoney(preview.creditsCents)],['net',signed(preview.netDeltaCents)]];break;
 case 'exclusive': rows=[['price',formatMoney(preview.priceCents)+' / '+formatMoney(preview.basePriceCents)],['priority',formatMW(preview.priorityMW)],['term',formatTerm(preview.term)]];break;
 case 'technology': rows=[['quantity',formatEquipment(preview.quantity)],['risk',formatPercent(preview.riskPercent/100,0)],['salvage',formatEquipment(preview.salvageQuantity)],['recovery',formatMoney(preview.recoveryCostCents)],['date',formatQuarter(preview.deliveryQuarter)]];break;
 case 'recovery': case 'equipment': rows=[['quantity',formatEquipment(preview.quantity)],['date',formatQuarter(preview.deliveryQuarter)]];break;
 }
 return <section className="pop-decision-preview" data-testid="dilemma-preview" data-preview-kind={preview.kind}>
 <strong>{t('title')}</strong><dl>{rows.map(([key,value])=><div key={key}><dt>{t(key)}</dt><dd>{value}</dd></div>)}</dl><small>{t('note')}</small></section>;
}
