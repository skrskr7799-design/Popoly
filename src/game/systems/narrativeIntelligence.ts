import type {GameState} from '../domain/types';
import {latestDossier} from './marketIntelligence';
import {rivalPublicationId} from '../news/projectNews';

/** Private analysis stays in the player's watch desk, never in public news.
 * Original paid predictions, evidence dates and confidence are immutable. */
export function narrativeIntelligence(s:GameState){
 if(s.narrativeVersion!==1)return undefined;
 const report=latestDossier(s),forecast=s.strategicIntelligence?.forecasts.at(-1);
 const current=report?.quarter===s.quarter?report:undefined;
 const relevant=forecast&&(forecast.quarter===s.quarter||forecast.resolution?.quarter===s.quarter)?forecast:undefined;
 if(!current&&!relevant)return undefined;
 const evidence=[...(current?.evidence??[]),...(relevant?.evidence??[])];
 const unique=[...new Map(evidence.map(e=>[rivalPublicationId(e),e])).entries()].map(([publicationId,e])=>({...e,publicationId}));
 return {report:current,forecast:relevant,evidence:unique};
}
