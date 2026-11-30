import type {GameState} from '../domain/types';
import {eventDraw} from './eventSeed';

export type RivalPosture='scale'|'capital'|'technology';
const postures:readonly RivalPosture[]=['scale','capital','technology'];
export const RIVAL_RELIABILITY_STEP_BPS=50;
export const RIVAL_RELIABILITY_CAP_BPS=9900;
export const RIVAL_MAINTENANCE_COST_CENTS=30_000_000;
export const RIVAL_POSTURES={
 scale:{reserveCents:100_000_000,expansionUtilization:.72,marginUtilization:.94,customerUtilization:.9,priceDiscount:.055,renewalDiscount:.06,auctionCeilingCents:95_000_000},
 capital:{reserveCents:250_000_000,expansionUtilization:.92,marginUtilization:.82,customerUtilization:.72,priceDiscount:.018,renewalDiscount:.02,auctionCeilingCents:60_000_000},
 technology:{reserveCents:150_000_000,expansionUtilization:.85,marginUtilization:.9,customerUtilization:.8,priceDiscount:.025,renewalDiscount:.03,auctionCeilingCents:75_000_000},
} as const;
/** Fixed from the campaign seed, separate stream; no rerolls, hidden player
 * data or save-specific random cursor. Legacy policies are unchanged. */
export function rivalPosture(s:Pick<GameState,'seed'|'rivalStrategyVersion'>):RivalPosture|undefined{
 return s.rivalStrategyVersion===1?postures[eventDraw(s.seed,1,'rival-posture-v1','kestrel-compute')%postures.length]:undefined;
}
export function rivalStrategy(s:GameState){
 const p=rivalPosture(s);return p===undefined?undefined:RIVAL_POSTURES[p];
}
export function rivalReserve(s:GameState){return rivalStrategy(s)?.reserveCents??100_000_000;}
