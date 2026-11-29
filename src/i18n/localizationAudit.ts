// Deliberately explicit exemptions: canonical brand and technical names only.
// Never infer a proper name merely because a string is capitalized.
const allowed = new Set([
 'Popoly','Meridian Group','Meridian','NodeWorks','Asterion AI','Kestrel Compute','Kestrel','Solara Grid','Silicon Vein',
 'Regional Herald','Pale Circuit','Quanta Forge','Vela Edge Systems','Aurelia Sovereign Investment Fund',
 'Mara Voss','Daniel Crow','Anna Lane','Hiroshi Tanaka','Inspector Ramos','Lena Orlova','Eleanor Ward','Adrian Keller','Selene Ardent',
 'USD','SLA','DSCR','MW','IT','CEO','CTO','AI','Q','EN','RU','—'
]);
const missing = new Set<string>();
const LIMIT = 2000;
export function recordMissingGameText(source:string):void {
 if(!source.trim()||allowed.has(source)||missing.has(source)||missing.size>=LIMIT)return;
 missing.add(source);
 if(import.meta.env.DEV)console.warn('[Popoly i18n] missing RU translation:',source);
}
export function missingGameText():readonly string[]{return [...missing].sort();}
export function clearMissingGameText():void{missing.clear();}
