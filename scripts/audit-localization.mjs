// TypeScript 7 no longer provides the old JavaScript compiler API.
// Use the TS/TSX parser bundled with our locked Vite/Rolldown toolchain.
import {parseSync} from 'rolldown/utils';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

function parse(file,source=fs.readFileSync(file,'utf8')){
 const result=parseSync(file,source);
 if(result.errors?.length)throw Error(file+': '+JSON.stringify(result.errors));
 const ast=result.program;
 assert.equal(ast?.type,'Program','Parser must expose an ESTree program');
 return {file,source,ast};
}
function walk(node,visit){
 if(!node||typeof node!=='object')return;
 if(Array.isArray(node)){for(const child of node)walk(child,visit);return;}
 if(typeof node.type!=='string')return;
 visit(node);
 for(const [key,child] of Object.entries(node))if(!['loc','range','parent'].includes(key))walk(child,visit);
}
const literal=n=>n?.type==='Literal'&&typeof n.value==='string'?n.value:n?.type==='TemplateLiteral'&&n.expressions.length===0?n.quasis[0].value.cooked:undefined;
const name=n=>n?.type==='Identifier'?n.name:literal(n);
const props=n=>n?.type==='ObjectExpression'?n.properties.filter(p=>p.type==='Property'):[];
const dict=new Set(),semantic=new Map(),exempt=new Set();
walk(parse('src/i18n/localizationAudit.ts').ast,n=>{
 if(n.type==='VariableDeclarator'&&name(n.id)==='allowed'&&n.init?.type==='NewExpression'){
  const a=n.init.arguments[0];if(a?.type==='ArrayExpression')for(const e of a.elements){const v=literal(e);if(v!==undefined)exempt.add(v);}
 }
});
assert.ok(exempt.has('Selene Ardent'),'Explicit canonical name exemptions must be loaded');
const readDict=n=>{for(const p of props(n)){const k=name(p.key);if(k!==undefined){assert.ok(!dict.has(k),'Duplicate RU dictionary key: '+k);dict.add(k);}}};
walk(parse('src/i18n/game.ts').ast,n=>{
 if(n.type==='VariableDeclarator'&&name(n.id)==='ru')readDict(n.init);
 if(n.type==='CallExpression'&&n.callee.type==='MemberExpression'&&name(n.callee.object)==='Object'&&name(n.callee.property)==='assign'&&name(n.arguments[0])==='ru')
  for(const a of n.arguments.slice(1))readDict(a);
});
walk(parse('src/i18n/gameMessages.ts').ast,n=>{
 if(n.type!=='Property')return;
 const p=new Map(props(n.value).map(p=>[name(p.key),literal(p.value)]));
 if(p.has('en')&&p.has('ru')){
  assert.ok(p.get('en')&&p.get('ru'),'Both languages must be present');
  assert.ok(!semantic.has(p.get('en')),'Duplicate English news message');
  semantic.set(p.get('en'),{id:name(n.key),ru:p.get('ru')});
 }
});
assert.ok(dict.size>0,'Legacy dictionary extraction must not be empty');
assert.ok(semantic.size>=18,'News catalog extraction must not be empty or incomplete');
const files=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):/\.tsx?$/.test(e.name)&&!e.name.endsWith('.test.ts')&&!e.name.endsWith('.test.tsx')?[path.join(dir,e.name)]:[]);
const missing=[],dynamic=[],jsxText=[],actorUnmapped=[];
let actorSummaryVariants=0;
const location=(sf,n)=>({file:sf.file,line:sf.source.slice(0,n.start).split('\n').length});
function inspectSummary(expr,sf){
 const value=literal(expr);
 if(value!==undefined){actorSummaryVariants++;if(!semantic.has(value))actorUnmapped.push({...location(sf,expr),source:value});}
 else if(expr?.type==='ConditionalExpression'){inspectSummary(expr.consequent,sf);inspectSummary(expr.alternate,sf);}
 else actorUnmapped.push({...location(sf,expr),source:sf.source.slice(expr.start,expr.end),reason:'dynamic summary requires explicit catalog mapping'});
}
for(const file of files('src/game')){
 const sf=parse(file);
 walk(sf.ast,n=>{
  if(n.type==='CallExpression'&&name(n.callee)==='gameText'){
   const arg=n.arguments[0],value=literal(arg);
   if(value===undefined)dynamic.push({...location(sf,n),expression:arg?sf.source.slice(arg.start,arg.end):''});
   else if(!dict.has(value)&&!semantic.has(value)&&!exempt.has(value))missing.push({...location(sf,n),source:value});
  }
  if(n.type==='JSXText'&&n.value.trim())jsxText.push({...location(sf,n),source:n.value.trim()});
  if(file.replaceAll('\\','/').endsWith('/actors.ts')&&n.type==='Property'&&name(n.key)==='summary')inspectSummary(n.value,sf);
 });
}
assert.ok(actorSummaryVariants>=13,'Actor summary extraction must cover all existing variants');
fs.mkdirSync('audit-results',{recursive:true});
const report={canonicalExemptions:exempt.size,catalogEntries:semantic.size,legacyKeys:dict.size,actorSummaryVariants,missingLiteralSites:missing,dynamicSites:dynamic,rawJsxTextSites:jsxText,unmappedActorSummaries:actorUnmapped};
fs.writeFileSync('audit-results/localization.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({catalogEntries:semantic.size,legacyKeys:dict.size,actorSummaryVariants,missingLiteralSites:missing.length,dynamicSites:dynamic.length,rawJsxTextSites:jsxText.length,unmappedActorSummaries:actorUnmapped.length},null,2));
if(actorUnmapped.length||missing.length)process.exitCode=1;
