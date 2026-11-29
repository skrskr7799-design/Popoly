import {useState} from 'react';
import {artAvailable,artRegistry,artUrl,artWidth,type ArtId} from './assets';
import './scene-art.css';
export function SceneArt({id,priority=false,alt='',className='',sizes}:{id:ArtId;priority?:boolean;alt?:string;className?:string;sizes?:string}){
 const [failed,setFailed]=useState<ArtId|null>(null);
 const present=artAvailable(id)&&failed!==id;
 const portrait=artRegistry[id].portrait;
 return <div className={'pop-scene-art '+className} data-art={id} data-art-status={present?'available':'fallback'} aria-hidden={alt?undefined:true}>
  {present&&<img key={id} src={artUrl(id)} srcSet={artUrl(id,true)+' '+(portrait?'288w':'768w')+', '+artUrl(id)+' '+(artWidth(id)+'w')} sizes={sizes??(portrait?'(max-width: 640px) 144px, 300px':'(max-width: 820px) 100vw, 1200px')} alt={alt} loading={priority?'eager':'lazy'} fetchPriority={priority?'high':'auto'} decoding="async" onError={()=>setFailed(id)}/>}
 </div>;
}
