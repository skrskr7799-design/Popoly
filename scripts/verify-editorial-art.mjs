import {createHash} from 'node:crypto';
import {existsSync,readFileSync,readdirSync} from 'node:fs';

const folder=new URL('../src/game/art/news-images/',import.meta.url);
const manifestPath=new URL('../docs/F8A_EDITORIAL_ART_MANIFEST.json',import.meta.url);
const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));
const files=readdirSync(folder).filter(name=>name.endsWith('.webp')).sort();
const expected=manifest.images.map(row=>row.file).sort();
if(manifest.count!==72||manifest.images.length!==72||new Set(expected).size!==72||JSON.stringify(files)!==JSON.stringify(expected))throw Error('Unexpected editorial image inventory');
let total=0;
for(const row of manifest.images){
 if(!/^news-[a-z-]+-[abcd]\.webp$/.test(row.file))throw Error('Invalid filename '+row.file);
 const path=new URL(row.file,folder);
 if(!existsSync(path))throw Error('Missing '+row.file);
 const b=readFileSync(path);
 if(b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WEBP')throw Error('Invalid WebP '+row.file);
 if(b.length!==row.bytes||createHash('sha256').update(b).digest('hex')!==row.sha256)throw Error('Integrity mismatch '+row.file);
 if(row.width*9!==row.height*16)throw Error('Invalid recorded aspect ratio '+row.file);
 total+=b.length;
}
if(total!==manifest.totalBytes||total>5_000_000)throw Error('Editorial pack size mismatch');
console.log('Verified '+files.length+' editorial WebP images, '+total+' bytes');
