import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';

const marker=readFileSync('src/game/art/assetAvailability.ts','utf8');
const ids=JSON.parse(marker.match(/installedArt: readonly string\[\] = (\[[\s\S]*?\]);/)?.[1]??'null');
const widths=JSON.parse(marker.match(/installedArtWidths: Readonly<Record<string, number>> = (\{[\s\S]*?\});/)?.[1]??'null');
const root='public/assets/popoly';
const requirePack=process.argv.includes('--require-pack');
const assert=(ok,message)=>{if(!ok)throw Error(message);};
assert(Array.isArray(ids)&&widths&&typeof widths==='object','Invalid art installation marker');
if(ids.length===0&&!existsSync(root+'/manifest.json')){
 assert(!requirePack,'The approved Popoly art pack must be installed.');
 console.log('Art pack NOT installed: fallback-only build. Visual acceptance blocked.');
 process.exit(0);
}
assert(ids.length===37&&new Set(ids).size===37,'Expected 37 distinct installed art ids');
const manifest=JSON.parse(readFileSync(root+'/manifest.json','utf8'));
assert(manifest.version===1&&manifest.assets.length===37,'Expected version 1 and 37 manifest entries');
const registry=readFileSync('src/game/art/assets.ts','utf8');
const groupsText=registry.match(/const groups = \{([\s\S]*?)\} as const;/)?.[1]??'';
const declared=Object.fromEntries([...groupsText.matchAll(/(environments|characters|events):\[([^\]]+)\]/g)].flatMap(([,category,values])=>[...values.matchAll(/'([^']+)'/g)].map(([,id])=>[id,category])));
assert(Object.keys(declared).length===37,'Art registry must enumerate exactly 37 ids');
const expected=new Set();
let bytes=0;
for(const [index,asset] of manifest.assets.entries()){
 assert(asset.number===index+1&&declared[asset.id]===asset.category&&ids.includes(asset.id),'Invalid or unmapped asset '+asset.id);
 assert(asset.source===( [18,21,24,37].includes(asset.number)?'replacement':'original-zip'),'Incorrect approved source: '+asset.id);
 for(const variant of ['full','small']){
  const file=root+'/'+asset.category+'/'+asset.id+(variant==='small'?'-small':'')+'.webp';
  const record=asset.variants[variant];assert(record.path===file&&!expected.has(file),'Invalid variant path: '+file);
  expected.add(file);
  const data=readFileSync(resolve(file));
  assert(data.subarray(0,4).toString()==='RIFF'&&data.subarray(8,12).toString()==='WEBP','Not a WebP: '+file);
  assert(data.length===record.bytes&&createHash('sha256').update(data).digest('hex')===record.sha256,'Asset checksum mismatch: '+file);
  assert(record.width>0&&record.height>0&&Math.abs(record.width/record.height-(asset.category==='characters'?.75:16/9))<.03,'Invalid aspect ratio: '+file);
  assert(variant!=='full'||widths[asset.id]===record.width,'Incorrect responsive width: '+file);
  assert(variant!=='small'||record.width===(asset.category==='characters'?288:768),'Incorrect small width: '+file);
  bytes+=data.length;
 }
}
const actual=['environments','characters','events'].flatMap(category=>readdirSync(root+'/'+category).filter(f=>f.endsWith('.webp')).map(f=>root+'/'+category+'/'+f));
assert(actual.length===74&&actual.every(f=>expected.has(f)),'Unexpected or missing WebP files');
console.log('Verified 37 approved assets, 74 WebP files, '+bytes+' bytes.');
