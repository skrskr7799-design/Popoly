import {describe,it,expect} from 'vitest';
import {gameMessages,type GameMessageId} from '../../i18n/gameMessages';
import {editorialHash,editorialImageName,editorialSubjects} from './editorialArt';

describe('F8A editorial image selection',()=>{
 it('maps every published semantic message to an editorial subject',()=>{
  expect(Object.keys(editorialSubjects).sort()).toEqual(Object.keys(gameMessages).sort());
  for(const template of Object.keys(gameMessages) as GameMessageId[]){
   expect(editorialImageName(template,'record-42')).toMatch(/^news-[a-z-]+-[abcd]\.webp$/);
  }
 });
 it('is deterministic and varies across publication identities',()=>{
  const names=Array.from({length:40},(_,i)=>editorialImageName('actor.demand-growth','record-'+i));
  expect(new Set(names).size).toBe(4);
  expect(editorialImageName('actor.demand-growth','record-42')).toBe(editorialImageName('actor.demand-growth','record-42'));
  expect(editorialHash('abc')).toBe(440920331);
 });
 it('uses only neutral contextual cyber imagery',()=>{
  for(let i=0;i<40;i++)expect(editorialImageName('press.cyber-incident','record-'+i)).toMatch(/-(b|d)\.webp$/);
 });
});
