import {describe,it,expect} from 'vitest';
import {gameTemplates,formatGameTemplate,quantity,remainingQuarterText} from './gameTemplates';
describe('F8A dynamic localization',()=>{
 it('keeps placeholders identical across languages',()=>{
  const keys=(s:string)=>[...s.matchAll(/\{(\w+)\}/g)].map(m=>m[1]).sort();
  for(const template of Object.values(gameTemplates)){
   expect(keys(template.ru)).toEqual(keys(template.en));
   expect(template.ru).not.toBe(template.en);
   expect(template.ru).toMatch(/[А-Яа-яЁё]/);
  }
 });
 it('localizes units and decimal separators without changing numerical meaning',()=>{
  expect(quantity(2.5,'MW','en',1)).toBe('2.5 MW');
  expect(quantity(2.5,'MW','ru',1)).toBe('2,5 МВт');
  expect(quantity(6,'MW-eq','ru')).toBe('6 МВт-экв.');
  expect(quantity(0.5,'pp','ru',2)).toBe('0,50 п.п.');
  expect(quantity(4,'MWh','ru')).toBe('4 МВт·ч');
  expect(quantity(1,'MW-quarter','ru')).toBe('1 МВт·квартал');
  expect(quantity(25,'bps','ru')).toBe('25 б.п.');
  expect(quantity(2,'qtr','ru')).toBe('2 кв.');
  expect(quantity(25,'bps','en')).toBe('25 bps');
  expect(quantity(2,'qtr','en')).toBe('2 qtr');
 });
 it('interpolates localized values and maintains Russian plural forms',()=>{
  expect(formatGameTemplate('project.capacity','ru',{installed:quantity(2,'MW','ru'),operational:quantity(1.5,'MW','ru')})).toBe('+2 МВт установленной мощности · +1,5 МВт операционного предела');
  expect(remainingQuarterText(1,'ru')).toBe('Осталось: 1 квартал');
  expect(remainingQuarterText(2,'ru')).toBe('Осталось: 2 квартала');
  expect(remainingQuarterText(5,'ru')).toBe('Осталось: 5 кварталов');
  expect(remainingQuarterText(1,'en')).toBe('1 quarter remaining');
 });
});
