import type {GameState,LenderState,ValidationIssue} from '../domain/types';
export interface BankPolicy {
 lenderId:string; cashCents:number; portfolioPrincipalCents:number; distressedPrincipalCents:number;
 liquidityRatio:number; distressedRatio:number; reserveCents:number; newLendingCapacityCents:number;
 minimumCreditScore:number; maxLoanToAnnualCashFlow:number; baseQuarterlyInterestRate:number;
 stance:'expansion'|'normal'|'tight'|'restricted';
}
/** Only represented loan principal and cash: this is a simplified portfolio
 * model, not a regulatory capital or depositor balance sheet. No new cash. */
export function bankPolicy(state:GameState,lender:LenderState):BankPolicy{
 const cash=state.organizations.find(o=>o.id===lender.organizationId)?.cashCents??0;
 const loans=state.debts.filter(d=>d.lenderId===lender.organizationId&&d.principalCents>0&&d.paymentStatus!=='settled');
 const principal=loans.reduce((n,d)=>n+d.principalCents,0);
 const distressed=loans.filter(d=>d.paymentStatus==='defaulted'||d.paymentStatus==='overdue'||d.covenantStatus==='breached'||(d.arrearsInterestCents??0)>0||(d.arrearsPrincipalCents??0)>0).reduce((n,d)=>n+d.principalCents,0);
 const assets=cash+principal,liquidity=assets>0?cash/assets:0,bad=principal>0?distressed/principal:0;
 const reserveRatio=lender.riskAppetite==='conservative'?.22:lender.riskAppetite==='growth'?.12:.17;
 const reserve=Math.ceil(assets*(reserveRatio+bad*.12));
 const free=Math.max(0,Math.min(lender.availableCapacityCents,cash-reserve));
 const stance:BankPolicy['stance']=free===0||liquidity<.15||bad>=.5?'restricted':liquidity<.35||bad>=.15?'tight':liquidity>=.7&&bad===0?'expansion':'normal';
 const spread=stance==='restricted'?.012:stance==='tight'?.006:stance==='expansion'?-.002:0;
 const scoreDelta=stance==='restricted'?100:stance==='tight'?55:stance==='expansion'?-20:0;
 const multiplier=stance==='restricted'?.35:stance==='tight'?.65:stance==='expansion'?1.1:1;
 return {lenderId:lender.organizationId,cashCents:cash,portfolioPrincipalCents:principal,distressedPrincipalCents:distressed,
  liquidityRatio:liquidity,distressedRatio:bad,reserveCents:reserve,newLendingCapacityCents:Math.floor(free* (stance==='restricted'?.25:stance==='tight'?.65:1)),
  minimumCreditScore:Math.max(300,Math.min(850,lender.minimumCreditScore+scoreDelta)),maxLoanToAnnualCashFlow:lender.maxLoanToAnnualCashFlow*multiplier,
  baseQuarterlyInterestRate:Math.max(.005,Number((lender.baseQuarterlyInterestRate+spread).toFixed(6))),stance};
}
/** Activate only at a settled boundary, so old locked plans retain their
 * original rules. Existing offers and debt instruments are never repriced. */
export function advanceBankingMarket(state:GameState):GameState{
 if(state.bankingMarketEnabled||!state.campaignIdentity||state.quarter<3)return state;
 return {...state,bankingMarketEnabled:true};
}
export function validateBankingMarket(state:GameState):ValidationIssue[]{
 if(state.bankingMarketEnabled===undefined)return [];
 if(state.bankingMarketEnabled!==true||state.quarter<3)return [{code:'banking.state_invalid',message:'Banking market activation is invalid.'}];
 return [];
}
