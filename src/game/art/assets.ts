import {installedArt,installedArtWidths} from './assetAvailability';
const groups = {
 environments:['headquarters','strategic-center','boardroom','negotiations','global-markets','intelligence-center','research-lab','industrial-complex','nodeworks-datacenter','energy-infrastructure','financial-center','main-menu'],
 characters:['mara-voss','daniel-crow','anna-lane','hiroshi-tanaka','inspector-ramos','lena-orlova','eleanor-ward','adrian-keller','selene-ardent'],
 events:['event-exclusive-contract','event-grid-outage','event-executive-poaching','event-equipment-shortage','event-regulatory-review','event-energy-shock','event-activist-investor','event-press-leak','event-cyber-incident','event-quanta-forge','event-credit-pressure','event-premium-sla','event-power-auction','event-rival-distress','event-technology-breakthrough','event-sovereign-capital'],
} as const;
export type ArtId=(typeof groups)[keyof typeof groups][number];
export type ArtCategory=keyof typeof groups;
export const artRegistry=Object.fromEntries(Object.entries(groups).flatMap(([category,ids])=>ids.map(id=>[id,{category,portrait:category==='characters'}]))) as Record<ArtId,{category:ArtCategory;portrait:boolean}>;
const installed=new Set(installedArt);
export function artAvailable(id:ArtId){return installed.has(id);}
export function artUrl(id:ArtId,small=false){
 return import.meta.env.BASE_URL+'assets/popoly/'+artRegistry[id].category+'/'+id+(small?'-small':'')+'.webp';
}

export function artWidth(id:ArtId){return installedArtWidths[id]??(artRegistry[id].portrait?900:1536);}
