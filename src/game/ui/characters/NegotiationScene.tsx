import {SceneArt} from '../../art/SceneArt';
import type {ArtId} from '../../art/assets';
import './negotiation-scene.css';

export function NegotiationScene({art,kicker,title,description,context}:{art:ArtId;kicker:string;title:string;description?:string;context?:string}){
 return <div className="pop-negotiation-scene" data-testid="negotiation-scene">
  <SceneArt id={art}/>
  <div className="pop-negotiation-caption"><span>{kicker}</span><h3>{title}</h3>{description&&<p>{description}</p>}{context&&<small>{context}</small>}</div>
 </div>;
}
