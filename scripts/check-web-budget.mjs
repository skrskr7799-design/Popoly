import {readFileSync,readdirSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {resolve} from 'node:path';

const root='dist',dir=resolve(root,'assets');
const html=readFileSync(resolve(root,'index.html'),'utf8');
const files=readdirSync(dir).filter(f=>/\.(js|css)$/.test(f));
const sizes=files.map(file=>{const bytes=readFileSync(resolve(dir,file));return {file,raw:bytes.length,gzip:gzipSync(bytes).length};});
const js=sizes.filter(f=>f.file.endsWith('.js')),css=sizes.filter(f=>f.file.endsWith('.css'));
const entry=js.filter(f=>html.includes('/assets/'+f.file)||html.includes('./assets/'+f.file));
const sum=rows=>rows.reduce((n,f)=>n+f.gzip,0);
for(const row of sizes)console.log(row.file+' raw='+row.raw+' gzip='+row.gzip);
console.log(JSON.stringify({entryScripts:entry.map(r=>r.file),entryGzip:sum(entry),allJsGzip:sum(js),allCssGzip:sum(css)},null,2));
// F7F monolith: 288.44 kB gzip; 31.98 kB CSS. Allow explicit headroom
// for approved features while requiring separate route chunks and a smaller entry.
if(!entry.length||js.length<3||sum(entry)>270000||sum(js)>330000||sum(css)>42000)
 throw Error('Web payload budget exceeded or workspace splitting absent');
// HTML entry bytes are not total first-navigation network bytes. Shared static
// imports, images and browser cache behavior are separately inspected.
