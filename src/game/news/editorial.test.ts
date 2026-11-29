import {describe,it,expect} from 'vitest';
import {gameMessages} from '../../i18n/gameMessages';
import {editorialHeadlines,editorialIdentity,editorialLayouts,editorialTopics,editorialQuarter} from './editorial';
import {newsSources,projectNews} from './projectNews';
import {CampaignSession} from '../campaign/session';

describe('F8A editorial presentation contract',()=>{
 it('covers every source, message and supported layout in both languages',()=>{
  expect(Object.keys(editorialIdentity).sort()).toEqual(Object.keys(newsSources).sort());
  expect(Object.keys(editorialHeadlines).sort()).toEqual(Object.keys(gameMessages).sort());
  expect(Object.keys(editorialLayouts)).toHaveLength(5);
  expect(Object.keys(editorialTopics)).toHaveLength(6);
  for(const h of Object.values(editorialHeadlines)){
   expect(h.en.trim()).not.toBe('');
   expect(h.ru).toMatch(/[А-Яа-яЁё]/);
   expect(h.ru).not.toBe(h.en);
  }
 });
 it('renders quarter precision without inventing calendar dates',()=>{
  expect(editorialQuarter(1,'en')).toBe('Q1 2035');
  expect(editorialQuarter(5,'ru')).toBe('1-й квартал 2036 г.');
 });
 it('renders only publications produced by authoritative settlement',()=>{
  const session=CampaignSession.start({seed:2035});
  expect(projectNews(session.state)).toEqual([]);
  const result=session.advance();expect(result.ok).toBe(true);if(!result.ok)return;
  const items=projectNews(result.state);
  expect(items.length).toBeGreaterThan(0);
  for(const item of items){
   expect(editorialHeadlines[item.templateId].en).toBeTruthy();
   expect(editorialLayouts[item.layout].ru).toBeTruthy();
   expect(item.sourceId).not.toBe('insider-brief');
  }
 });
});
