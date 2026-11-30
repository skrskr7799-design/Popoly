import {eventInt} from './eventSeed';
import type {GameState} from '../domain/types';

/** Stable scenario variation, independent of character and decision rolls.
 * The reference seed deliberately retains the original market progression. */
export const variedScenario=(state:GameState)=>state.scenarioRulesVersion===1&&state.seed!==2035;
export function demandGrowth(state:GameState,legacyRoll:number){
 return variedScenario(state)?eventInt(state.seed,state.quarter,'scenario-demand-v1','asterion-ai',200,1000)/10000:.05+legacyRoll*.04;
}
export function energyPriceFactor(state:GameState,legacyFactor:number){
 return variedScenario(state)?legacyFactor*(1+eventInt(state.seed,state.quarter,'scenario-price-v1','north-region',-100,100)/10000):legacyFactor;
}
export function shipmentInterrupted(state:GameState,orderId:string,legacyHash:number){
 return variedScenario(state)?eventInt(state.seed,state.quarter,'scenario-supply-v1',orderId,0,99)<33:legacyHash%3===0;
}
