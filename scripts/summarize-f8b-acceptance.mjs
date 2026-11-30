import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const root=process.argv[2]??'acceptance-shards';
const original=[1,7,11,19,42,73,99,127,255,511,1024,2035];
const seeds=[...new Set([...original,...Array.from({length:100},(_,i)=>i+1)])].slice(0,100);
const modes=['growth','disciplined','grid-disciplined'];
const issues=[],rows=[],choices={},eventCounts={};
let sampledBranches=0;
const expectedKey=new Set(seeds.flatMap(seed=>modes.map(mode=>seed+':'+mode)));
const keys=new Set();
const counters=['seen','feasible','cashWins','deliveryWins','pareto','longCashWins','equipmentWins','eightQuarterCashWins','eightQuarterAssetWins','eightQuarterCapacityWins'];
for(let shard=0;shard<4;shard++){
 const file=join(root,'f8b-acceptance-'+shard,'f8b-acceptance-'+shard+'.json');
 let d;
 try{d=JSON.parse(readFileSync(file,'utf8'));}catch(error){issues.push('Missing or invalid shard '+shard+': '+error.message);continue;}
 if(d.decisionBalanceVersion!==1||d.exclusiveTierVersion!==1||d.shard!==shard||JSON.stringify(d.seeds)!==JSON.stringify(seeds.slice(shard*25,(shard+1)*25))||JSON.stringify(d.policies)!==JSON.stringify(modes)||d.horizon!==40||d.rows.length!==75)issues.push('Shard metadata mismatch '+shard);
 if(d.problems.length||d.branchFailures.length)issues.push('Simulation failures in shard '+shard);
 if(d.settledQuarters!==d.rows.reduce((sum,r)=>sum+r.settled,0))issues.push('Incorrect quarter total '+shard);
 for(const r of d.rows){
  const key=r.seed+':'+r.mode;
  if(!expectedKey.has(key)||keys.has(key))issues.push('Unexpected or duplicate trajectory '+key);
  keys.add(key);
  if(r.settled!==r.trace.length||r.settled>40||r.settled!==40&&r.terminal!=='liquidated')issues.push('Incomplete trajectory '+key);
  rows.push(r);
 }
 sampledBranches+=d.sampledBranches;
 for(const [key,n] of Object.entries(d.eventCounts))eventCounts[key]=(eventCounts[key]??0)+n;
 for(const [key,row] of Object.entries(d.sampledChoices)){
  const target=choices[key]??(choices[key]=Object.fromEntries(counters.map(c=>[c,0])));
  for(const c of counters)target[c]+=row[c]??0;
  for(const c of ['cashWitness','deliveryWitness','longCashWitness','equipmentWitness','eightQuarterWitness'])if(row[c]!==undefined&&target[c]===undefined)target[c]=row[c];
 }
}
for(const key of expectedKey)if(!keys.has(key))issues.push('Missing trajectory '+key);
const distribution=values=>{
 const sorted=[...values].sort((a,b)=>a-b),n=sorted.length;
 if(!n)return null;
 const p=q=>sorted[Math.floor((n-1)*q)];
 return {min:sorted[0],p10:p(.1),median:(sorted[Math.floor((n-1)/2)]+sorted[Math.floor(n/2)])/2,p90:p(.9),max:sorted[n-1]};
};
const metrics=['holdingCashCents','operatingCashCents','cashLessLiabilitiesCents','recordedBookNetAssetsCents','recordedLiquidationNetAssetsCents','effectiveMW','equipmentMW','interestArrearsCents','payablesCents'];
const contribution=r=>r.trace.reduce((n,t)=>n+t.contributionCents,0);
const projectCost=r=>r.trace.reduce((n,t)=>n+t.commitmentsCents+t.gridContributionCents,0);
const byMode=Object.fromEntries(modes.map(mode=>{
 const rs=rows.filter(r=>r.mode===mode);
 return [mode,{trajectories:rs.length,completed:rs.filter(r=>r.settled===40).length,liquidated:rs.filter(r=>r.final.status==='liquidated').length,
  final:Object.fromEntries(metrics.map(k=>[k,distribution(rs.map(r=>r.final[k]))])),
  totalOperatingContributionCents:distribution(rs.map(contribution)),totalInvestedCents:distribution(rs.map(projectCost)),redirectedMW:distribution(rs.map(r=>r.redirectedMW)),
  commissionedGridProjects:distribution(rs.map(r=>(r.trace.at(-1)?.gridProjects??[]).filter(p=>p.status==='commissioned').length))}];
}));
const paired={};
for(const [base,target] of [['growth','disciplined'],['disciplined','grid-disciplined']]){
 const pairs=seeds.flatMap(seed=>{const a=rows.find(r=>r.seed===seed&&r.mode===base),b=rows.find(r=>r.seed===seed&&r.mode===target);return a&&b&&a.settled===40&&b.settled===40?[{a,b}]:[];});
 paired[base+' -> '+target]={completePairs:pairs.length,deltas:Object.fromEntries(metrics.map(k=>{
  const v=pairs.map(({a,b})=>b.final[k]-a.final[k]);return [k,{...distribution(v),positive:v.filter(n=>n>0).length,negative:v.filter(n=>n<0).length,tied:v.filter(n=>n===0).length}];
 }))};
}
// Missing winning witnesses are evidence for design review, not silently
// excluded, nor treated as a technical simulation failure.
const balanceReview=Object.entries(choices).filter(([,v])=>v.feasible>0&&v.cashWins+v.deliveryWins+v.longCashWins+v.equipmentWins+v.eightQuarterCashWins+v.eightQuarterAssetWins+v.eightQuarterCapacityWins===0).map(([choice,v])=>({choice,feasible:v.feasible,pareto:v.pareto}));
const summary={decisionBalanceVersion:1,exclusiveTierVersion:1,seeds,trajectories:rows.length,settledQuarters:rows.reduce((n,r)=>n+r.settled,0),sampledBranches,byMode,paired,eventCounts,choices,balanceReview,issues};
mkdirSync('audit-results',{recursive:true});
writeFileSync('audit-results/f8b-acceptance-summary.json',JSON.stringify(summary,null,2));
console.log(JSON.stringify({trajectories:summary.trajectories,settledQuarters:summary.settledQuarters,sampledBranches,byMode,paired,balanceReview,issues},null,2));
if(issues.length)process.exitCode=1;
