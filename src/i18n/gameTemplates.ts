import type { Locale } from './translations';
import {localizedNumber,localizedQuarterCount} from './gameMessages';

type Unit = 'MW'|'MW-eq'|'MWh'|'pp'|'MW-quarter'|'bps'|'qtr';
const units:Record<Locale,Record<Unit,string>>={
 en:{MW:'MW','MW-eq':'MW-eq',MWh:'MWh',pp:'pp','MW-quarter':'MW-quarter',bps:'bps',qtr:'qtr'},
 ru:{MW:'МВт','MW-eq':'МВт-экв.',MWh:'МВт·ч',pp:'п.п.','MW-quarter':'МВт·квартал',bps:'б.п.',qtr:'кв.'},
};
export function unitLabel(unit:Unit,locale:Locale):string{return units[locale][unit];}
export function quantity(value:number,unit:Unit,locale:Locale,digits?:number):string{
 return localizedNumber(value,locale,digits===undefined?{maximumFractionDigits:3}:{minimumFractionDigits:digits,maximumFractionDigits:digits})+' '+unitLabel(unit,locale);
}
export const gameTemplates={
 'project.capacity':{en:'+{installed} installed capacity · +{operational} operational limit',ru:'+{installed} установленной мощности · +{operational} операционного предела'},
 'project.equipment':{en:'+{equipment} equipment allocation',ru:'+{equipment} выделенного оборудования'},
 'project.power':{en:'+{power} firm grid capacity',ru:'+{power} гарантированной мощности энергосети'},
 'project.resilience':{en:'+{gain} service reliability',ru:'+{gain} надёжности услуг'},
 'project.intelligence':{en:'+{gain} intelligence confidence points',ru:'+{gain} п. достоверности разведданных'},
 'finance.grid-reduction':{en:'grid allocation −{power}',ru:'выделенная мощность −{power}'},
 'finance.reliability-reduction':{en:'service reliability −{penalty}',ru:'надёжность услуг −{penalty}'},
 'project.remaining':{en:'{term} remaining',ru:'Осталось: {term}'},
} as const satisfies Record<string,Record<Locale,string>>;
export type TemplateId=keyof typeof gameTemplates;
type Params<S extends string> = S extends `${string}{${infer Key}}${infer Tail}` ? Key|Params<Tail> : never;
export function formatGameTemplate<K extends TemplateId>(id:K,locale:Locale,values:Record<Params<typeof gameTemplates[K]['en']>,string>):string{
 const template=gameTemplates[id][locale] as string;
 return template.replace(/\{(\w+)\}/g,(_,key:string)=>{
  if(!Object.hasOwn(values,key))throw Error('Missing game template parameter: '+id+'/'+key);
  return (values as Record<string,string>)[key]!;
 });
}
export function remainingQuarterText(count:number,locale:Locale):string{
 return formatGameTemplate('project.remaining',locale,{term:localizedQuarterCount(count,locale)});
}
