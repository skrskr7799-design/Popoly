import {describe,it,expect,afterEach} from 'vitest';
import {useI18n} from './index';
import {tr} from './legacy';
import {translations} from './translations';

afterEach(()=>useI18n.setState({locale:'ru'}));
describe('legacy prototype locale adapter',()=>{
 it('preserves the original dictionary and interpolation in both locales',()=>{
  for(const locale of ['ru','en'] as const){
   useI18n.setState({locale});
   expect(tr('appSubtitle')).toBe(translations[locale].appSubtitle);
   expect(tr('log_turn',{name:'Meridian'})).toBe(translations[locale].log_turn!.replaceAll('{name}','Meridian'));
   expect(tr('missing-test-key')).toBe('missing-test-key');
  }
 });
});
