import {describe,it,expect} from 'vitest';
import {CampaignSession,CAMPAIGN_SIMULATION_VERSION,isCampaignSimulationCompatible} from '../campaign/session';
import {createCampaignSave,serializeCampaignSave} from '../persistence/save';
import {loadCampaignSave} from '../persistence/load';
import {isPulsePlan,pulseCommands} from '../campaign/quarterPulse';

describe('Interactive workload planning',()=>{
 it('locks a workload order, rejects excessive targets and retains it through save and monthly settlement',async()=>{
  const session=CampaignSession.start({seed:2035,eventRulesVersion:1});
  const plan={workloadDecisions:[{companyId:'nodeworks',desiredWorkloadMW:15}]};
  expect(isPulsePlan(plan)).toBe(true);
  expect(isPulsePlan({workloadDecisions:[{companyId:'nodeworks',desiredWorkloadMW:NaN}]})).toBe(false);
  expect(session.beginQuarter({workloadDecisions:[{companyId:'nodeworks',desiredWorkloadMW:100}]}).ok).toBe(false);
  expect(session.beginQuarter(plan).ok).toBe(true);
  expect(session.advanceMonth(1,1).ok).toBe(true);
  const pulse=session.quarterPulse!;
  const save=await createCampaignSave(session.state,{campaignId:'workload',simulationVersion:CAMPAIGN_SIMULATION_VERSION,createdAt:'2035-01-01T00:00:00Z',updatedAt:'2035-01-01T00:00:00Z',quarterPulse:pulse});
  if(!save.ok)throw Error(save.error.message);
  const loaded=await loadCampaignSave(serializeCampaignSave(save.value),{isSimulationCompatible:isCampaignSimulationCompatible,isScenarioCompatible:()=>true});
  if(!loaded.ok)throw Error(loaded.error.message);
  expect(loaded.value.save.quarterPulse).toEqual(pulse);
  expect(pulseCommands(pulse,session.state).workloadDecisions).toEqual(plan.workloadDecisions);
  expect(session.advanceMonth(1,2).ok).toBe(true);
  const result=session.advanceMonth(1,3);
  if(!result.ok||result.kind!=='resolved')throw Error('Settlement failed');
  expect(result.report.companies.find(c=>c.companyId==='nodeworks')!.operations.deliveredWorkloadMW).toBe(15);
 });
});
