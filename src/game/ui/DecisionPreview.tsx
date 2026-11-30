import {useGameLocale} from '../../i18n/game';
import {formatMW,formatMoney,formatEquipment,formatQuarter,formatPercent,formatTerm,formatPP} from './format';
import type {DecisionPreview as Preview} from '../systems/dilemmaPreview';

const labels={
 duration:['Repair forecast','Прогноз ремонта'],
 reserve:['Available emergency reserve','Доступный аварийный резерв'],
 rented:['Reserved emergency power','Арендуемая мощность'],
 contracted:['Contracted workload','Контрактная нагрузка'],
 flexible:['Flexible workload','Гибкая нагрузка'],
 rate:['Emergency tariff per MW-week','Аварийный тариф за МВт-неделю'],
 cost:['Rental cost range','Диапазон расходов на аренду'],
 margin:['Reliability margin','Запас надёжности'],
 stress:['Net revenue change if reliability falls 1.5 pp','Изменение чистой выручки при падении надёжности на 1,5 п.п.'],
 compliant:['Net revenue change at full compliance','Изменение чистой выручки при полном соблюдении SLA'],
 spare:['Unused effective capacity','Свободная эффективная мощность'],
 discount:['Discount cost on current delivered volume','Цена скидки при текущем объёме обслуживания'],
 breakEven:['Extra volume for revenue break-even (excludes extra costs)','Дополнительный объём для сохранения выручки (без учёта дополнительных затрат)'],
 upperRevenue:['Maximum extra quarterly revenue at current capacity','Максимальный прирост квартальной выручки при текущей мощности'],
 breakEvenPossible:['Revenue break-even physically possible','Физическая возможность сохранить выручку'],
 refusal:['Counteroffer rejection probability','Вероятность отказа на встречное предложение'],
 redirect:['Maximum flexible volume at risk','Максимальная гибкая нагрузка под риском'],
 kept:['Recent service commitments kept','Недавние выполненные обязательства'],
 setbacks:['Recent service failures','Недавние нарушения обязательств'],
 promisesKept:['Recent strategic promises kept','Недавние выполненные стратегические обещания'],
 promisesBroken:['Recent strategic promises broken','Недавние нарушенные стратегические обещания'],
 optionSavings:['Pilot option savings','Экономия по опциону пилотной партии'],
 optionExpiry:['Pilot option expiry','Срок действия опциона пилотной партии'],
 title:['Static decision estimate','Статическая оценка решения'],
 delivery:['Delivered workload','Обслуженная нагрузка'],
 delta:['Operating contribution change incl. decision cost','Изменение операционного потока с учётом цены решения'],
 credits:['Service credits','Компенсации по SLA'],
 shortfall:['Contracted workload shortfall','Недопоставка по обязательным контрактам'],
 reliability:['Current physical reliability','Текущая физическая надёжность'],
 target:['Required reliability','Требуемая надёжность'],
 gross:['Gross contract revenue','Валовая выручка по контракту'],
 net:['Net revenue change','Изменение чистой выручки по контракту'],
 tier:['Standard-rate volume threshold','Порог объёма по обычной цене'],
 price:['Binding / current price','Цена предложения / текущая цена'],
 priority:['Priority workload ceiling','Предельная приоритетная нагрузка'],
 term:['Term','Срок'],
 quantity:['Equipment on delivery','Оборудование при поставке'],
 date:['Delivery quarter','Квартал поставки'],
 risk:['Milestone failure risk','Риск провала этапа'],
 salvage:['Partial delivery if salvaged','Частичная поставка при компромиссе'],
 recovery:['Additional rework cost','Дополнительная цена доработки'],
 fleet:['Commissioned equipment','Введённое оборудование'],
 pending:['Existing pending lots (optimistic delivery)','Уже заказанные партии (при полной поставке)'],
 ceiling:['Physical ceiling excluding equipment','Предел мощности без учёта оборудования'],
 extraCapacity:['Additional effective capacity after existing orders','Прирост эффективной мощности после текущих заказов'],
 extraDelivery:['Additional delivery at current allocated demand','Прирост обслуживания при текущем спросе'],
 extraContribution:['Additional quarterly operating contribution','Прирост квартального операционного потока'],
 payback:['Simple payback after delivery','Простая окупаемость после поставки'],
 note:['Uses current known conditions; excludes future changes and is not a guaranteed outcome.','При текущих известных условиях; будущие изменения не учитываются. Результат не гарантирован.'],
} as const;

export function DecisionPreview({preview}:{preview:Preview}){
 const locale=useGameLocale(), t=(key:keyof typeof labels)=>labels[key][locale==='ru'?1:0];
 const signed=(value:number)=>(value>0?'+':value<0?'−':'')+formatMoney(Math.abs(value));
 let rows:[keyof typeof labels,string][];
 switch(preview.kind){
 case 'outage': rows=[['duration',locale==='ru'?'2–6 недель':'2–6 weeks'],['reserve',formatMW(preview.reserveAvailableMW)],['rented',formatMW(preview.reservedMW,2)],['contracted',formatMW(preview.contractedMW,2)],['flexible',formatMW(preview.flexibleMW,2)],['reliability',formatPercent(preview.reliability,2)],['cost',formatMoney(preview.minCostCents)+' – '+formatMoney(preview.maxCostCents)],['delivery',formatMW(preview.minDeliveredMW,2)+' – '+formatMW(preview.maxDeliveredMW,2)],['credits',formatMoney(preview.minCreditsCents)+' – '+formatMoney(preview.maxCreditsCents)],['shortfall',formatMW(preview.minShortfallMW,2)+' – '+formatMW(preview.maxShortfallMW,2)],['delta',signed(preview.minContributionCents)+' – '+signed(preview.maxContributionCents)]];if(preview.rateCentsPerMWWeek!==undefined&&preview.reservedMW>0)rows.splice(3,0,['rate',formatMoney(preview.rateCentsPerMWWeek)]);break;
 case 'operations': rows=[['delivery',formatMW(preview.deliveredMW,2)],['delta',signed(preview.contributionDeltaCents)],['credits',formatMoney(preview.creditsCents)],['shortfall',formatMW(preview.contractedShortfallMW,2)]];break;
 case 'sla': rows=[['delivery',formatMW(preview.deliveredMW,2)],['reliability',formatPercent(preview.reliability,2)],['target',formatPercent(preview.target,2)],['gross',formatMoney(preview.grossCents)],['credits',formatMoney(preview.creditsCents)],['net',signed(preview.netDeltaCents)]];if(preview.marginPP!==undefined)rows.push(['margin',formatPP(preview.marginPP)],['stress',signed(preview.downsideDeltaCents!)],['compliant',signed(preview.compliantDeltaCents!)]);break;
 case 'exclusive': rows=[['price',formatMoney(preview.priceCents)+' / '+formatMoney(preview.basePriceCents)],['priority',formatMW(preview.priorityMW)],['term',formatTerm(preview.term)]];if(preview.baselineMW!==undefined)rows.push(['tier',formatMW(preview.baselineMW,2)]);if(preview.spareMW!==undefined)rows.push(['spare',formatMW(preview.spareMW,2)],['discount',formatMoney(preview.discountCostCents!)],['breakEven',formatMW(preview.breakEvenExtraMW!,2)]);if(preview.maxRevenueDeltaCents!==undefined)rows.push(['upperRevenue',signed(preview.maxRevenueDeltaCents)],['breakEvenPossible',preview.revenueBreakEvenPossible?(locale==='ru'?'Да, при достаточном спросе':'Yes, with sufficient demand'):(locale==='ru'?'Нет, без расширения или изменения нагрузки':'No, without expansion or workload change')]);break;
 case 'counter': rows=[['refusal',formatPercent(preview.rejectionPercent/100,0)],['redirect',formatMW(preview.maximumRedirectMW)],['kept',String(preview.kept)],['setbacks',String(preview.setbacks)]];if(preview.promisesKept!==undefined)rows.push(['promisesKept',String(preview.promisesKept)],['promisesBroken',String(preview.promisesBroken)]);break;
 case 'technology': rows=[['quantity',formatEquipment(preview.quantity)],['risk',formatPercent(preview.riskPercent/100,0)],['salvage',formatEquipment(preview.salvageQuantity)],['recovery',formatMoney(preview.recoveryCostCents)],['date',formatQuarter(preview.deliveryQuarter)]];if(preview.optionSavingsCents!==undefined)rows.push(['optionSavings',formatMoney(preview.optionSavingsCents)],['optionExpiry',formatQuarter(preview.optionExpiresQuarter!)]);break;
 case 'recovery': case 'equipment': rows=[['quantity',formatEquipment(preview.quantity)],['date',formatQuarter(preview.deliveryQuarter)]];break;
 }
 const investment=(preview.kind==='technology'||preview.kind==='equipment'||preview.kind==='recovery')?preview.investment:undefined;
 if(investment)rows.push(['fleet',formatEquipment(investment.currentFleetMW)],['pending',formatEquipment(investment.pendingMW)],['ceiling',formatMW(investment.otherPhysicalCeilingMW,2)],['extraCapacity',formatMW(investment.incrementalEffectiveMW,2)],['extraDelivery',formatMW(investment.incrementalDeliveryMW,2)],['extraContribution',signed(investment.incrementalContributionCents)],['payback',investment.paybackQuarters===null?(locale==='ru'?'Не окупается при текущих условиях':'No payback at current conditions'):formatTerm(Math.ceil(investment.paybackQuarters))]);
 return <section className="pop-decision-preview" data-testid="dilemma-preview" data-preview-kind={preview.kind}>
 <strong>{t('title')}</strong><dl>{rows.map(([key,value])=><div key={key}><dt>{t(key)}</dt><dd>{value}</dd></div>)}</dl><small>{t('note')}</small>{investment&&<small>{locale==='ru'?'Оценка при полной поставке и использовании всего распределённого спроса. Не учитывает сроки ожидания, риск, новые контракты, финансирование и амортизацию.':'Assumes full delivery and all allocated demand planned. Excludes waiting time, risk, new contracts, financing and depreciation.'}</small>}</section>;
}
