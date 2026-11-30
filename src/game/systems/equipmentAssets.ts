import type {CorporateAsset,GameState,ValidationIssue} from '../domain/types';
import {moneyFromCents} from '../domain/money';
import {getInitiativeDefinition} from '../scenario/initiatives';
import {QUANTA_TERMS} from './quantaForge';

const PREFIX='delivered-equipment:';
export const EQUIPMENT_USEFUL_LIFE_QUARTERS=20;
interface Lot {id:string;deliveryQuarter:number;costCents:number}

/** Only physically delivered, historically paid lots qualify. Capitalize
 * purchase price, not urgency/freight/rework fees; partial salvage recognizes
 * the delivered fraction of original price. No cash entry on recognition. */
function deliveredLots(s:GameState):Lot[]{
 const lots:Lot[]=[];
 for(const o of s.equipmentOrders){
  if(o.buyerId!=='nodeworks'||o.status!=='delivered')continue;
  const p=s.projects.find(p=>p.initiativeId==='secure-equipment-allocation'&&p.startedQuarter===o.placedQuarter&&p.remainingQuarters===0);
  if(p)lots.push({id:'standard:'+o.id,deliveryQuarter:o.disruption?.arrivalQuarter??o.deliveryQuarter,costCents:getInitiativeDefinition('secure-equipment-allocation')!.upfrontCostCents});
 }
 for(const o of s.procurementOrders??[]){
  if(o.buyerId==='nodeworks'&&o.status==='delivered')lots.push({id:'procurement:'+o.id,deliveryQuarter:o.deliveryQuarter,costCents:o.costCents});
 }
 for(const p of s.quantaProjects??[]){
  if(p.status!=='delivered')continue;
  const purchase=s.dilemmaHistory?.find(r=>r.family==='quanta-offer'&&r.quarter===p.startedQuarter&&r.choiceId===p.mode);
  if(purchase)lots.push({id:'quanta:'+p.id,deliveryQuarter:p.deliveryQuarter,costCents:Math.floor(purchase.costCents*p.deliveredMW/QUANTA_TERMS[p.mode].quantity)});
 }
 return lots;
}
export function equipmentLotValues(costCents:number,deliveryQuarter:number,valuationQuarter:number){
 const age=Math.max(0,valuationQuarter-deliveryQuarter-1);
 const bookValueCents=moneyFromCents(Math.floor(costCents*Math.max(0,EQUIPMENT_USEFUL_LIFE_QUARTERS-age)/EQUIPMENT_USEFUL_LIFE_QUARTERS));
 return {bookValueCents,realizableValueCents:moneyFromCents(Math.floor(bookValueCents/2))};
}
function expectedAssets(s:GameState):CorporateAsset[]{
 const liquidation=s.administrationCases?.find(c=>c.entityId==='nodeworks'&&c.status==='liquidated');
 const disposedQuarter=liquidation?.resolvedQuarter;
 return deliveredLots(s).filter(l=>l.deliveryQuarter<s.quarter).map(l=>({
  id:PREFIX+l.id,ownerId:'nodeworks',assetClass:'compute-equipment',
  ...equipmentLotValues(l.costCents,l.deliveryQuarter,disposedQuarter??s.quarter),
  ...(disposedQuarter!==undefined?{disposedQuarter}:{})
 }));
}
/** Rebuild only our derived register. Existing assets, collateral and cash
 * are left untouched. Disposal values freeze at the liquidation quarter. */
export function reconcileEquipmentAssets(s:GameState):GameState{
 if(s.assetLedgerVersion!==1)return s;
 return {...s,assets:[...(s.assets??[]).filter(a=>!a.id.startsWith(PREFIX)),...expectedAssets(s)]};
}
export function validateEquipmentAssets(s:GameState):ValidationIssue[]{
 const actual=(s.assets??[]).filter(a=>a.id.startsWith(PREFIX));
 const invalid=():ValidationIssue[]=>[{code:'asset.equipment_register_invalid',message:'Delivered equipment asset register does not match purchase history.'}];
 if(s.assetLedgerVersion===undefined)return actual.length?invalid():[];
 if(s.assetLedgerVersion!==1||s.outageBalanceVersion!==1)return invalid();
 const expected=expectedAssets(s);
 if(actual.length!==expected.length)return invalid();
 for(const e of expected){
  const a=actual.find(a=>a.id===e.id);
  if(!a||a.ownerId!==e.ownerId||a.assetClass!==e.assetClass||a.bookValueCents!==e.bookValueCents||a.realizableValueCents!==e.realizableValueCents||a.securedDebtId!==undefined||a.disposedQuarter!==e.disposedQuarter)return invalid();
 }
 return [];
}
