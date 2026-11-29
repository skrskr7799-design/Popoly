import type { Locale } from './translations';

/** Stable semantic IDs; preserve existing English summaries for legacy reports. */
export const gameMessages = {
  "actor.demand-growth": { en: "Asterion AI expanded its compute demand forecast.", ru: "Asterion AI повысила прогноз спроса на вычислительные мощности." },
  "actor.terms-tight": { en: "Kestrel Compute revised its commercial terms as available capacity tightened.", ru: "Kestrel Compute пересмотрела коммерческие условия на фоне дефицита свободных мощностей." },
  "actor.terms-competitive": { en: "Kestrel Compute revised its commercial terms to compete for additional customer workload.", ru: "Kestrel Compute пересмотрела коммерческие условия, чтобы привлечь дополнительную клиентскую нагрузку." },
  "actor.expansion-completed": { en: "Kestrel Compute brought additional capacity online after securing 2 MW of firm grid capacity.", ru: "Kestrel Compute ввела дополнительные мощности в эксплуатацию после получения 2 МВт гарантированной мощности энергосети." },
  "actor.equipment-delivery-delayed": { en: "Kestrel Compute has completed construction but its equipment delivery is not ready.", ru: "Kestrel Compute завершила строительство, но оборудование ещё не готово к поставке." },
  "actor.expansion-delayed": { en: "Kestrel Compute completed construction but its expansion is waiting for firm grid capacity.", ru: "Kestrel Compute завершила строительство, но для запуска расширения не хватает гарантированной мощности энергосети." },
  "actor.expansion-started": { en: "Kestrel Compute secured equipment allocation and began a capacity expansion programme.", ru: "Kestrel Compute зарезервировала оборудование и начала программу расширения мощностей." },
  "actor.equipment-procurement-delayed": { en: "Kestrel Compute could not secure a place in Silicon Vein’s constrained delivery window.", ru: "Компании Kestrel Compute не удалось зарезервировать место в ограниченном графике поставок Silicon Vein." },
  "actor.contract-expired": { en: "A fixed-term compute agreement expired without a completed renewal; the customer began reallocating the uncovered workload.", ru: "Срок договора на вычислительные услуги истёк без продления. Клиент начал перераспределять нагрузку, оставшуюся без контракта." },
  "actor.customer-allocation": { en: "Asterion AI reviewed provider pricing, reliability and available capacity, then reallocated flexible compute demand.", ru: "Asterion AI оценила цены, надёжность и доступные мощности поставщиков, после чего перераспределила гибкую вычислительную нагрузку." },
  "actor.energy-tight": { en: "Solara Grid raised energy pricing amid tight regional capacity.", ru: "Solara Grid повысила цены на электроэнергию на фоне дефицита мощностей в регионе." },
  "actor.energy-adjusted": { en: "Solara Grid adjusted energy pricing to current regional conditions.", ru: "Solara Grid скорректировала цены на электроэнергию с учётом текущей ситуации в регионе." },
  "actor.regulatory-review": { en: "The Infrastructure Authority opened a regional grid concentration review.", ru: "Управление инфраструктуры начало проверку концентрации мощностей региональной энергосети." },
  "press.cyber-incident": { en: "Pale Circuit disruption affects NodeWorks", ru: "Сбой, связанный с Pale Circuit, нарушил работу NodeWorks" },
  "press.service-leak": { en: "Documents confirm NodeWorks service credits", ru: "Документы подтверждают компенсации NodeWorks за нарушение SLA" },
  "press.supplier-booking": { en: "Kestrel reserves another equipment lot", ru: "Kestrel резервирует новую партию оборудования" },
  "press.grid-payment-delay": { en: "Grid bulletin reports Kestrel payment delay", ru: "Энергетический бюллетень сообщает о задержке платежа Kestrel" },
  "press.factory-expansion": { en: "Silicon Vein expands production capacity", ru: "Silicon Vein расширяет производственные мощности" },
} as const satisfies Record<string,Record<Locale,string>>;
export type GameMessageId = keyof typeof gameMessages;
const sourceIds = new Map<string,GameMessageId>(Object.entries(gameMessages).map(([id,m])=>[m.en,id as GameMessageId]));
export function messageIdForSource(source:string):GameMessageId|undefined {return sourceIds.get(source);}
export function formatGameMessage(id:GameMessageId,locale:Locale):string {return gameMessages[id][locale];}

/** Localized presentation only: the simulation keeps integer cents and MW values. */
export function localizedNumber(value:number,locale:Locale,options:Intl.NumberFormatOptions={}):string {return new Intl.NumberFormat(locale==='ru'?'ru-RU':'en-GB',options).format(value);}
export function localizedQuarterCount(count:number,locale:Locale):string {
 const n=localizedNumber(count,locale);
 if(locale==='en')return n+(count===1?' quarter':' quarters');
 const form=new Intl.PluralRules('ru-RU').select(count);
 return n+' '+(form==='one'?'квартал':form==='few'?'квартала':'кварталов');
}
