import type {GameState} from '../domain/types';
import {moneyFromCents} from '../domain/money';
import {bankPolicy} from './bankingMarket';

export const RIVAL_LOAN_ID='kestrel-expansion-loan';
export const RIVAL_CREDIT_BANK='northstar-commercial-bank';
export const RIVAL_CREDIT_LIMIT=100_000_000;
export const RIVAL_CREDIT_TERM=8;
export const RIVAL_CREDIT_RATE=.03;
export const RIVAL_CREDIT_MIN_COVERAGE=1.5;

/** A bounded first commercial product. The bank uses its real remaining cash,
 * lending capacity and portfolio reserve. No offer to an insolvent borrower,
 * no refinance, no second loan. The credit funds a validated expansion only. */
export function rivalCreditAmount(s:GameState,shortfall:number,operatingMargin:number):number{
 if(s.rivalCreditVersion!==1||s.quarter<2||!Number.isSafeInteger(shortfall)||shortfall<=0||shortfall>RIVAL_CREDIT_LIMIT||s.debts.some(d=>d.borrowerId==='kestrel-compute'))return 0;
 const bank=s.lenders.find(l=>l.organizationId===RIVAL_CREDIT_BANK);
 if(!bank)return 0;
 const policy=bankPolicy(s,bank);
 if(policy.newLendingCapacityCents<shortfall||policy.baseQuarterlyInterestRate>RIVAL_CREDIT_RATE)return 0;
 const service=Math.ceil(shortfall/RIVAL_CREDIT_TERM)+Math.round(shortfall*RIVAL_CREDIT_RATE);
 return operatingMargin>=service*RIVAL_CREDIT_MIN_COVERAGE&&shortfall<=Math.floor(operatingMargin*4*policy.maxLoanToAnnualCashFlow)?shortfall:0;
}
/** Caller has already checked all physical and financial conditions.
 * Same DebtInstrument as player loans; no private repayment engine. */
export function fundRivalExpansion(s:GameState,amount:number){
 const firm=s.organizations.find(o=>o.id==='kestrel-compute')!;
 const bank=s.organizations.find(o=>o.id===RIVAL_CREDIT_BANK)!;
 const lender=s.lenders.find(l=>l.organizationId===RIVAL_CREDIT_BANK)!;
 bank.cashCents=moneyFromCents(bank.cashCents-amount);
 lender.availableCapacityCents=moneyFromCents(lender.availableCapacityCents-amount);
 firm.cashCents=moneyFromCents(firm.cashCents+amount);
 firm.debtCents=moneyFromCents(firm.debtCents+amount);
 s.debts.push({id:RIVAL_LOAN_ID,borrowerId:firm.id,lenderId:bank.id,principalCents:moneyFromCents(amount),quarterlyInterestRate:RIVAL_CREDIT_RATE,scheduledPrincipalCentsPerQuarter:moneyFromCents(Math.ceil(amount/RIVAL_CREDIT_TERM)),maturityQuarter:s.quarter+RIVAL_CREDIT_TERM-1,paymentStatus:'current'});
}
export function rivalBankArrears(s:GameState){
 return s.debts.filter(d=>d.borrowerId==='kestrel-compute').reduce((n,d)=>n+(d.arrearsInterestCents??0)+(d.arrearsPrincipalCents??0),0);
}
