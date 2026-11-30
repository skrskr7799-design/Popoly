import type {GameState} from '../domain/types';
// Scheduled ordinary resolutions every two quarters; board decisions and secondary transfers are not resolutions.
export const ASSEMBLY_MESSAGE='Shareholder resolutions require the next even-quarter assembly.';
export const assemblyRestricted=(s:GameState,q=s.quarter)=>s.assemblyVersion===1&&q%2!==0;

/** Existing legal-entity obligations and deterministic integer-cent distributions. */
export function clearObligations(s:GameState,id:string){
 return !(s.operatingPayables??[]).some(p=>p.entityId===id&&p.outstandingAmountCents>0)&&!s.debts.some(d=>d.borrowerId===id&&((d.arrearsPrincipalCents??0)>0||(d.arrearsInterestCents??0)>0||d.paymentStatus==='defaulted'||d.covenantStatus==='breached'));
}
export function distributionTransfers(id:string,amount:number,issued:number,holders:readonly {ownerId:string;shares:number}[]){
 const owners=holders.filter(o=>o.shares>0).sort((a,b)=>a.ownerId.localeCompare(b.ownerId));
 let used=0;
 return owners.map((o,i)=>{const cents=i===owners.length-1?amount-used:Number(BigInt(amount)*BigInt(o.shares)/BigInt(issued));used+=cents;return {fromId:id,toId:o.ownerId,cents};}).filter(t=>t.cents>0);
}
