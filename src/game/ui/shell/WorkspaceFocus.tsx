import {createContext,useContext,useEffect,useLayoutEffect,useState,type ReactNode} from 'react';
import {gameText} from '../../../i18n/game';
import {LayoutList,Focus} from 'lucide-react';
import './workspace-focus.css';

type Scope={focused:boolean;active:string;navId:string;jump:(id:string)=>void;toggle:()=>void};
const Context=createContext<Scope|null>(null);
export function WorkspaceFocus({initial,navId,children}:{initial:string;navId:string;children:ReactNode}){
 const [focused,setFocused]=useState(false),[active,setActive]=useState(initial);
 const [pending,setPending]=useState<string|null>(null);
 useLayoutEffect(()=>{
  if(!pending)return;
  const target=document.getElementById(pending);
  target?.focus({preventScroll:true});target?.scrollIntoView({block:'start',behavior:'instant'});
  setPending(null);
 },[pending]);
 useEffect(()=>{
  const reveal=(event:Event)=>{
   if(!(event instanceof CustomEvent)||typeof event.detail!=='string')return;
   const target=document.getElementById(event.detail);
   const section=target?.closest<HTMLElement>('.pop-terminal-section,.pop-empire-section');
   if(!section||!section.hidden)return;
   const nav=document.getElementById(navId);
   if(!nav?.parentElement?.contains(section))return;
   setActive(section.id);
  };
  document.addEventListener('popoly:reveal-workspace',reveal);
  return ()=>document.removeEventListener('popoly:reveal-workspace',reveal);
 },[navId]);
 const jump=(id:string)=>{if(id!==navId)setActive(id);setPending(id);};
 const toggle=()=>{setFocused(v=>!v);setPending(navId);};
 return <Context.Provider value={{focused,active,navId,jump,toggle}}>{children}</Context.Provider>;
}
export function useWorkspaceFocus(){const scope=useContext(Context);if(!scope)throw Error('WorkspaceFocus provider required');return scope;}
export function WorkspaceFocusToggle(){
 const {focused,toggle,navId}=useWorkspaceFocus();
 return <button type="button" className="pop-workspace-focus-toggle" data-testid={'focus-toggle-'+navId} aria-pressed={focused} onClick={toggle}>{focused?<LayoutList size={16}/>:<Focus size={16}/>}<span>{gameText(focused?'Show all sections':'Focus one section')}</span></button>;
}
