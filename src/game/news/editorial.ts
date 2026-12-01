import type {Locale} from '../../i18n/translations';
import type {GameMessageId} from '../../i18n/gameMessages';
import type {NewsCategory,NewsSource,NewsTemplate} from './projectNews';

type Bilingual={en:string;ru:string};
const pair=(en:string,ru:string):Bilingual=>({en,ru});
export const editorialIdentity={
 'regional-herald':{tagline:pair('Independent regional journalism','Независимая региональная журналистика'),mark:'RH'},
 'grid-bulletin':{tagline:pair('Energy & critical infrastructure','Энергетика и критическая инфраструктура'),mark:'GB'},
 'market-wire':{tagline:pair('Markets, capital & companies','Рынки, капитал и компании'),mark:'MW'},
 'regulatory-dispatch':{tagline:pair('Institutional public record','Официальные сведения и решения'),mark:'RD'},
 'industrial-ledger':{tagline:pair('Manufacturing & supply chains','Производство и цепочки поставок'),mark:'IL'},
 'insider-brief':{tagline:pair('Evidence & strategic intelligence','Сведения и стратегическая разведка'),mark:'IB'},
} satisfies Record<NewsSource,{tagline:Bilingual;mark:string}>;
export const editorialTopics={
 markets:pair('Markets','Рынки'),infrastructure:pair('Infrastructure','Инфраструктура'),industry:pair('Industry','Промышленность'),
 regulation:pair('Regulation','Регулирование'),reputation:pair('Reputation','Репутация'),intelligence:pair('Intelligence','Разведка'),
} satisfies Record<NewsCategory,Bilingual>;
export const editorialLayouts={
 article:pair('Lead story','Главный материал'),'market-brief':pair('Market brief','Рыночная сводка'),
 'official-bulletin':pair('Official bulletin','Официальный бюллетень'),'sector-report':pair('Sector report','Отраслевой отчёт'),
 'evidence-brief':pair('Evidence brief','Аналитическая записка'),
} satisfies Record<NewsTemplate,Bilingual>;
export const editorialCopy={
 newsroom:pair('Newsroom','Редакция'),read:pair('Read publication','Читать публикацию'),back:pair('Back to publications','К публикациям'),
 topic:pair('Topic','Тематика'),status:pair('Status','Статус'),quarter:pair('Publication quarter','Квартал публикации'),
 all:pair('All','Все'),reported:pair('Reported','Сообщается'),confirmed:pair('Confirmed','Подтверждено'),
 published:pair('Published','Опубликовано'),evidence:pair('Event quarter','Квартал события'),subject:pair('Subject','Участник события'),
 facts:pair('Record details','Сведения о событии'),context:pair('Editorial illustration — context only','Редакционная иллюстрация — только контекст'),
 body:pair('Public record','Публичные сведения'),empty:pair('No publications match these filters.','Нет публикаций по выбранным фильтрам.'),
 count:pair('Publications','Публикации'),press:pair('Go to decision desk','К решениям и ответам'),
} as const;
/** Headline is a concise rendering of the same evidence, not a new event. */
export const editorialHeadlines={
 'actor.demand-growth':pair('Asterion raises compute demand forecast','Asterion повышает прогноз спроса на вычисления'),
 'actor.terms-tight':pair('Kestrel revises terms amid capacity constraints','Kestrel меняет условия на фоне дефицита мощностей'),
 'actor.terms-competitive':pair('Kestrel revises terms to attract workloads','Kestrel меняет условия для привлечения нагрузки'),
 'actor.expansion-completed':pair('Kestrel brings new capacity online','Kestrel вводит новые мощности в эксплуатацию'),
 'actor.equipment-delivery-delayed':pair('Kestrel awaits equipment delivery','Kestrel ожидает поставку оборудования'),
 'actor.expansion-delayed':pair('Grid capacity delays Kestrel expansion','Дефицит мощности сети задерживает расширение Kestrel'),
 'actor.expansion-started':pair('Kestrel starts capacity expansion','Kestrel начинает расширение мощностей'),
 'actor.equipment-procurement-delayed':pair('Kestrel misses a Silicon Vein delivery slot','Kestrel не получает окно поставки Silicon Vein'),
 'actor.contract-expired':pair('Compute agreement expires without renewal','Договор на вычислительные услуги истекает без продления'),
 'actor.customer-allocation':pair('Asterion reallocates flexible demand','Asterion перераспределяет гибкий спрос'),
 'actor.energy-tight':pair('Solara Grid raises energy prices','Solara Grid повышает цены на электроэнергию'),
 'actor.energy-adjusted':pair('Solara Grid adjusts energy prices','Solara Grid корректирует цены на электроэнергию'),
 'actor.regulatory-review':pair('Authority opens grid concentration review','Управление начинает проверку концентрации мощностей сети'),
 'press.cyber-incident':pair('NodeWorks affected by Pale Circuit disruption','Сбой Pale Circuit затрагивает NodeWorks'),
 'press.service-leak':pair('Documents confirm NodeWorks service credits','Документы подтверждают компенсации NodeWorks за нарушение SLA'),
 'press.supplier-booking':pair('Kestrel reserves an equipment lot','Kestrel резервирует партию оборудования'),
 'press.grid-payment-delay':pair('Kestrel payment delay reported','Сообщается о задержке платежа Kestrel'),
 'rival.booking-bulletin':pair('Supplier confirms Kestrel reservation','Поставщик подтверждает резерв Kestrel'),
 'rival.payment-bulletin':pair('Grid records show Kestrel payment delay','Энергосеть подтверждает задержку оплаты Kestrel'),
 'rival.equipment-sale':pair('Kestrel sells commissioned equipment','Kestrel продаёт введённое в эксплуатацию оборудование'),
 'rival.power-release':pair('2 MW return to the regional power pool','2 МВт возвращаются в общий энергетический пул'),
 'press.factory-expansion':pair('Silicon Vein expands production','Silicon Vein расширяет производство'),
} satisfies Record<GameMessageId,Bilingual>;
export function editorialQuarter(quarter:number,locale:Locale):string{
 const year=2035+Math.floor((quarter-1)/4),q=(quarter-1)%4+1;
 return locale==='ru'?q+'-й квартал '+year+' г.':'Q'+q+' '+year;
}
