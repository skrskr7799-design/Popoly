import {describe,it,expect} from 'vitest';
import {formatGameMessage,gameMessages,messageIdForSource,localizedQuarterCount,type GameMessageId} from './gameMessages';
import {gameText} from './game';
import {clearMissingGameText,missingGameText} from './localizationAudit';
import {pressHeadlines} from '../game/ui/world/worldArt';

describe('F8A bilingual public messages',()=>{
 it('has unique English source mappings, nonempty distinct translations and stable IDs',()=>{
  const entries=Object.entries(gameMessages);
  // Protect the actual public message contract, not just its cardinality.
  const expected:GameMessageId[]=[
   'actor.demand-growth','actor.terms-tight','actor.terms-competitive',
   'actor.expansion-completed','actor.equipment-delivery-delayed','actor.expansion-delayed',
   'actor.expansion-started','actor.equipment-procurement-delayed','actor.contract-expired',
   'actor.customer-allocation','actor.energy-tight','actor.energy-adjusted','actor.regulatory-review',
   'press.cyber-incident','press.service-leak','press.supplier-booking','press.grid-payment-delay',
   'press.factory-expansion','rival.equipment-sale','rival.power-release',
   'rival.booking-bulletin','rival.payment-bulletin',
  ];
  expect(entries.map(([id])=>id).sort()).toEqual(expected.sort());
  expect(new Set(entries.map(([,m])=>m.en)).size).toBe(entries.length);
  clearMissingGameText();
  for(const [id,m] of entries){
   expect(messageIdForSource(m.en)).toBe(id);
   expect(formatGameMessage(id as GameMessageId,'en')).toBe(m.en);
   expect(gameText(m.en,'en')).toBe(m.en);
   expect(gameText(m.en,'ru')).toBe(m.ru);
   expect(m.ru).not.toBe(m.en);
   expect(m.ru).toMatch(/[А-Яа-яЁё]/);
  }
  expect(missingGameText()).toEqual([]);
 });
 it('covers every press headline and actor kind label',()=>{
  clearMissingGameText();
  for(const headline of Object.values(pressHeadlines))expect(messageIdForSource(headline)).toBeDefined();
  for(const label of ['demand growth','capacity expansion started','capacity expansion completed','capacity expansion delayed','equipment procurement delayed','equipment delivery delayed','energy price adjustment','regulatory review','customer allocation','competitor commercial terms','contract expired'])expect(gameText(label,'ru')).not.toBe(label);
  expect(missingGameText()).toEqual([]);
 });
 it('tracks unknown legacy copy but exempts canonical names; English stays unchanged',()=>{
  clearMissingGameText();
  expect(gameText('Unmapped example sentence','ru')).toBe('Unmapped example sentence');
  gameText('Unmapped example sentence','ru');
  gameText('NodeWorks','ru');
  gameText('English-only example','en');
  expect(missingGameText()).toEqual(['Unmapped example sentence']);
  clearMissingGameText();
 });
 it('covers the audited report and finance labels without fallback',()=>{
  clearMissingGameText();
  for(const source of ['Revenue','Investment','Reliability','Initiatives launched:','Projects completed:','Project capital committed:','Credit decision:','Debt arrears','Covenant','Restructuring','Refinanced','fee','Supplier restrictions active:','Facility limit','Undrawn','minimum score','max leverage','Security:','Grid','Equipment','Import JSON','% REL.']){
   expect(gameText(source,'ru')).not.toBe(source);
   expect(gameText(source,'en')).toBe(source);
  }
  expect(gameText('Selene Ardent','ru')).toBe('Selene Ardent');
  expect(missingGameText()).toEqual([]);
 });
 it('uses Russian plural rules and English singular/plural',()=>{
  for(const [n,expected] of [[1,'1 квартал'],[2,'2 квартала'],[5,'5 кварталов'],[11,'11 кварталов'],[21,'21 квартал']] as const)expect(localizedQuarterCount(n,'ru')).toBe(expected);
  expect(localizedQuarterCount(1,'en')).toBe('1 quarter');
  expect(localizedQuarterCount(2,'en')).toBe('2 quarters');
 });
});
