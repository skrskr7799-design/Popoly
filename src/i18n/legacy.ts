// Only the original board-game prototype needs this catalog. The campaign uses gameText.
import {useI18n as useLocale} from './index';
import {translations,type Locale} from './translations';

function lookup(locale: Locale, key: string): string {
  const table = translations[locale] as Record<string, string>;
  const fallback = translations.ru as Record<string, string>;
  return table[key] ?? fallback[key] ?? key;
}

function format(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  let out = template;
  for (const [k, v] of Object.entries(vars)) {
    out = out.replaceAll(`{${k}}`, String(v));
  }
  return out;
}

export function tr(key:string,vars?:Record<string,string|number>):string{
 return format(lookup(useLocale.getState().locale,key),vars);
}
export function useI18n(){
 return {...useLocale(),t:tr};
}
