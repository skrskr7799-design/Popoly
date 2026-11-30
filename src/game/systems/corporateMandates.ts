import type {GameState,ValidationIssue} from '../domain/types';
import {assemblyRestricted,clearObligations} from './shareholderAssembly';
import type {CorporateVote} from './corporateOwnership';
import {HALDEN_ID} from './activistInvestors';
import {AURELIA_ID} from './sovereignCapital';

export const MANDATES=['growth','distribution','stability'] as const;
export type Mandate=typeof MANDATES[number];
export interface MandateRecord {quarter:number;mandate:Mandate;issuedShares:number;votes:CorporateVote[]}
export type MandateResult={ok:true;state:GameState;record:MandateRecord}|{ok:false;issues:ValidationIssue[]};
const company=(s:GameState)=>s.operatingCompanies.find(c=>c.organizationId==='nodeworks');
const holdingVotes=(s:GameState)=>s.ownership.find(o=>o.companyId==='nodeworks'&&o.ownerId===s.holding.organizationId)?.votingShares??0;
export function mandateBallot(s:GameState,mandate:Mandate):CorporateVote[]{
 return s.ownership.filter(o=>o.companyId==='nodeworks'&&o.votingShares>0).map(o=>{
  const id=o.ownerId;
  const priority=id==='founders-employees'?'growth':id===HALDEN_ID?'distribution':id==='regional-infrastructure-fund'?(clearObligations(s,'nodeworks')?'distribution':'stability'):id===AURELIA_ID?'stability':undefined;
  return {ownerId:id,votes:o.votingShares,support:id===s.holding.organizationId||priority===mandate};
 });
}
const fail=(code:string,message:string):MandateResult=>({ok:false,issues:[{code,message}]});
const approved=(votes:CorporateVote[],issued:number)=>votes.reduce((n,v)=>n+(v.support?v.votes:0),0)>issued/2;
export function proposeMandate(s:GameState,q:number,mandate:Mandate):MandateResult{
 const c=company(s);
 if(s.assemblyVersion!==1||q!==s.quarter||assemblyRestricted(s)||!s.campaignIdentity||!c||(c.status??'operating')!=='operating'||holdingVotes(s)<=c.issuedShares/2||!MANDATES.includes(mandate))return fail('mandate.unavailable','A mandate requires an operating company, voting control and a current assembly.');
 if((s.mandateHistory??[]).some(r=>r.quarter===q))return fail('mandate.limit','A mandate has already been adopted at this assembly.');
 const votes=mandateBallot(s,mandate);
 if(!approved(votes,c.issuedShares))return fail('mandate.vote','The shareholder mandate was not approved.');
 const record={quarter:q,mandate,issuedShares:c.issuedShares,votes};
 return {ok:true,state:{...structuredClone(s),mandateHistory:[...(structuredClone(s.mandateHistory)??[]),record]},record};
}
const growthProjects=['capacity-expansion-phase-i','secure-equipment-allocation','negotiate-firm-power'];
export type MandateStatus='active'|'fulfilled'|'missed';
/** The window is the assembly quarter and the following quarter. No credit
 * for uncommitted plans; assess only settled facts, never future projections. */
export function mandateStatus(s:GameState,r:MandateRecord):MandateStatus{
 const rows=s.campaignIdentity?.quarters.filter(q=>q.quarter>=r.quarter&&q.quarter<r.quarter+2)??[];
 if(rows.length<2)return company(s)?.status==='liquidated'?'missed':'active';
 const met=r.mandate==='growth'?rows.some(q=>q.investmentCents>0&&q.projectsLaunched.some(id=>growthProjects.includes(id))):
 r.mandate==='distribution'?(s.corporateHistory??[]).some(q=>q.action==='distribute-dividend'&&q.quarter>=r.quarter&&q.quarter<r.quarter+2):
 rows.every(q=>q.status==='operating'&&q.operatingContributionCents>0&&!q.arrearsCents&&!q.payablesCents&&!q.covenantBreaches);
 return met?'fulfilled':'missed';
}
const rec=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const pos=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0;
export function isMandateRecord(v:unknown):v is MandateRecord{
 return rec(v)&&Object.keys(v).length===4&&pos(v.quarter)&&v.quarter%2===0&&MANDATES.some(m=>m===v.mandate)&&pos(v.issuedShares)&&Array.isArray(v.votes)&&v.votes.length>0&&v.votes.every(b=>rec(b)&&Object.keys(b).length===3&&typeof b.ownerId==='string'&&pos(b.votes)&&typeof b.support==='boolean');
}
export function validateMandates(s:GameState):ValidationIssue[]{
 const history=s.mandateHistory;
 if(history===undefined)return [];
 const bad=()=>[{code:'mandate.history_invalid',message:'Shareholder mandate history is invalid.'}];
 const c=company(s),identity=s.campaignIdentity;
 if(s.assemblyVersion!==1||!identity||!c||!Array.isArray(history)||!history.length)return bad();
 let last=identity.startedQuarter-1;
 for(const r of history){
  if(!isMandateRecord(r)||r.quarter<=last||r.quarter>s.quarter||r.issuedShares>c.issuedShares||new Set(r.votes.map(v=>v.ownerId)).size!==r.votes.length||r.votes.some(v=>!s.organizations.some(o=>o.id===v.ownerId))||r.votes.reduce((n,v)=>n+v.votes,0)!==r.issuedShares||!r.votes.some(v=>v.ownerId===s.holding.organizationId&&v.support&&v.votes>r.issuedShares/2)||!approved(r.votes,r.issuedShares))return bad();
  last=r.quarter;
 }
 return [];
}
