import {useState} from 'react';
import type {NewsItem} from '../news/projectNews';
import {SceneArt} from './SceneArt';
import {editorialImageName} from './editorialArt';

const images=import.meta.glob<string>('./news-images/*.webp',{eager:true,query:'?url',import:'default'});

export function EditorialArt({item,sizes}:{item:NewsItem;sizes?:string}){
 const name=editorialImageName(item.templateId,item.id);
 const url=images['./news-images/'+name];
 const [failed,setFailed]=useState<string|null>(null);
 if(!url||failed===name)return <SceneArt id={item.art} sizes={sizes}/>;
 return <div className="pop-scene-art" data-editorial-art={name} data-art-status="available" aria-hidden="true">
  <img key={name} src={url} alt="" loading="lazy" decoding="async" onError={()=>setFailed(name)}/>
 </div>;
}
