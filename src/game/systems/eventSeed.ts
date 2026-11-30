/** Domain-separated deterministic draws: no mutable RNG cursor or UI reroll. */
export type EventStream='outage-duration-v1'|'outage-reserve-v1'|'scenario-demand-v1'|'scenario-price-v1'|'scenario-supply-v1'|'exclusive-response-v1'|'rival-posture-v1';
export function eventDraw(seed:number,quarter:number,stream:EventStream,target:string):number{
 let h=2166136261;
 const key=JSON.stringify([seed,quarter,stream,target]);
 for(let i=0;i<key.length;i++)h=Math.imul(h^key.charCodeAt(i),16777619);
 h=Math.imul(h^(h>>>16),0x85ebca6b);
 h=Math.imul(h^(h>>>13),0xc2b2ae35);
 return (h^(h>>>16))>>>0;
}
export function eventInt(seed:number,quarter:number,stream:EventStream,target:string,min:number,max:number):number{
 if(!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||max<min||max-min>=0xffffffff)throw Error('Invalid event range');
 return min+eventDraw(seed,quarter,stream,target)%(max-min+1);
}
