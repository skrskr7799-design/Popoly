import type {GameState} from '../domain/types';
import {rivalReserve} from './rivalStrategy';
export type RivalCrisisPhase='normal'|'workout';
export const RIVAL_WORKOUT_SAVINGS_BPS=1500;
export const RIVAL_WORKOUT_SERVICE_PENALTY=.01;
export const RIVAL_RECOVERY_CLEAN_QUARTERS=2;
export function rivalCrisisPhase(s:GameState):RivalCrisisPhase{
 return s.rivalCrisisVersion===1?(s.rivalEconomy?.history.at(-1)?.crisisClosing??'normal'):'normal';
}
/** No forgiveness or new funding. Two consecutive solvent settlements at
 * the posture reserve are required to leave austerity. */
export function nextRivalCrisis(opening:RivalCrisisPhase,clean:number,arrears:number,cash:number,reserve:number){
 if(arrears>0||cash<reserve)return {crisisClosing:'workout' as const,crisisCleanQuarters:0};
 if(opening==='normal')return {crisisClosing:'normal' as const,crisisCleanQuarters:0};
 const count=clean+1;
 return count>=RIVAL_RECOVERY_CLEAN_QUARTERS?{crisisClosing:'normal' as const,crisisCleanQuarters:0}:{crisisClosing:'workout' as const,crisisCleanQuarters:count};
}
export function rivalCostSavings(s:GameState,base:number){
 return rivalCrisisPhase(s)==='workout'?Math.floor(base*RIVAL_WORKOUT_SAVINGS_BPS/10000):0;
}
/** Contractual quality proxy for customer allocation only. The maintained
 * engineering reliability and commissioned capacity are not rewritten. */
export function rivalServiceReliability(s:GameState,engineering:number){
 return Math.max(0,engineering-(rivalCrisisPhase(s)==='workout'?RIVAL_WORKOUT_SERVICE_PENALTY:0));
}
export function rivalRecoveryReserve(s:GameState){return rivalReserve(s);}
