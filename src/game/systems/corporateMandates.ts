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
 const strained=new Set(mandatePressure(s).map(p=>p.ownerId));
 return s.ownership.filter(o=>o.companyId==='nodeworks'&&o.votingShares>0).map(o=>{
  const id=o.ownerId;
  const priority=id==='founders-employees'?'growth':id===HALDEN_ID?'distribution':id==='regional-infrastructure-fund'?(clearObligations(s,'nodeworks')?'distribution':'stability'):id===AURELIA_ID?'stability':undefined;
  return {ownerId:id,votes:o.votingShares,support:id===s.holding.organizationId||priority===mandate||(mandate==='stability'&&strained.has(id))};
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
const settled=(s:GameState,from:number,to:number)=>s.campaignIdentity?.quarters.filter(q=>q.quarter>=from&&q.quarter<to)??[];
const healthy=(q:ReturnType<typeof settled>[number])=>q.status==='operating'&&q.operatingContributionCents>0&&!q.arrearsCents&&!q.payablesCents&&!q.covenantBreaches;
function delivered(s:GameState,mandate:Mandate,from:number,to:number){
 const rows=settled(s,from,to);
 if(mandate==='growth')return rows.some(q=>q.investmentCents>0&&q.projectsLaunched.some(id=>growthProjects.includes(id)));
 if(mandate==='distribution')return (s.corporateHistory??[]).some(q=>q.action==='distribute-dividend'&&q.quarter>=from&&q.quarter<to);
 return rows.some((q,i)=>healthy(q)&&rows[i+1]?.quarter===q.quarter+1&&healthy(rows[i+1]!));
}
/** Only actual two-quarter results, never uncommitted plans. */
export function mandateStatus(s:GameState,r:MandateRecord):MandateStatus{
 if(settled(s,r.quarter,r.quarter+2).length<2)return company(s)?.status==='liquidated'?'missed':'active';
 return delivered(s,r.mandate,r.quarter,r.quarter+2)?'fulfilled':'missed';
}
export const PRESSURE_QUARTERS=4;
export interface MandateGrievance{ownerId:string;mandate:Mandate;quarter:number;expiresQuarter:number}
/** Current minority supporters only. No hidden reputation score, no automatic
 * sale or dilution. A later real delivery or a fulfilled, supported stability
 * mandate can resolve a missed promise; merely voting again cannot. */
export function mandatePressure(s:GameState):MandateGrievance[]{
 if(s.assemblyVersion!==1||company(s)?.status==='liquidated')return [];
 const history=s.mandateHistory??[],result:MandateGrievance[]=[];
 for(const r of history){
  const deadline=r.quarter+2,expiresQuarter=deadline+PRESSURE_QUARTERS;
  if(s.quarter<deadline||s.quarter>=expiresQuarter||mandateStatus(s,r)!=='missed'||delivered(s,r.mandate,deadline,s.quarter+1))continue;
  for(const v of r.votes){
   if(!v.support||v.ownerId===s.holding.organizationId||!s.ownership.some(o=>o.companyId==='nodeworks'&&o.ownerId===v.ownerId&&o.votingShares>0))continue;
   if(history.some(l=>l.quarter>=deadline&&l.mandate==='stability'&&l.votes.some(b=>b.ownerId===v.ownerId&&b.support)&&mandateStatus(s,l)==='fulfilled'))continue;
   result.push({ownerId:v.ownerId,mandate:r.mandate,quarter:r.quarter,expiresQuarter});
  }
 }
 return result;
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
