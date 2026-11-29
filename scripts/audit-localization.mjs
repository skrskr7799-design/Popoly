import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';

const parse=p=>ts.createSourceFile(p,fs.readFileSync(p,'utf8'),ts.ScriptTarget.Latest,true,p.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
const walk=(node,visit)=>{visit(node);ts.forEachChild(node,child=>walk(child,visit));};
const literal=n=>n&&(ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n))?n.text:undefined;
const dict=new Set(),semantic=new Map();
walk(parse('src/i18n/game.ts'),n=>{
 if(ts.isVariableDeclaration(n)&&n.name.getText()==='ru'&&n.initializer&&ts.isObjectLiteralExpression(n.initializer))
  for(const p of n.initializer.properties)if(ts.isPropertyAssignment(p))dict.add(literal(p.name)??p.name.getText());
 if(ts.isCallExpression(n)&&n.expression.getText()==='Object.assign'&&n.arguments[0]?.getText()==='ru')
  for(const a of n.arguments.slice(1))if(ts.isObjectLiteralExpression(a))
   for(const p of a.properties)if(ts.isPropertyAssignment(p))dict.add(literal(p.name)??p.name.getText());
});
walk(parse('src/i18n/gameMessages.ts'),n=>{
 if(!ts.isPropertyAssignment(n)||!ts.isObjectLiteralExpression(n.initializer))return;
 const props=new Map(n.initializer.properties.filter(ts.isPropertyAssignment).map(p=>[p.name.getText(),literal(p.initializer)]));
 if(props.has('en')&&props.has('ru'))semantic.set(props.get('en'),{id:literal(n.name)??n.name.getText(),ru:props.get('ru')});
});
const files=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):/\.tsx?$/.test(e.name)&&!e.name.endsWith('.test.ts')?[path.join(dir,e.name)]:[]);
const missing=[],dynamic=[],jsxText=[],actorUnmapped=[];
const location=(sf,n)=>({file:sf.fileName,line:sf.getLineAndCharacterOfPosition(n.getStart(sf)).line+1});
for(const file of files('src/game')){
 const sf=parse(file);
 walk(sf,n=>{
  if(ts.isCallExpression(n)&&n.expression.getText(sf)==='gameText'){
   const value=literal(n.arguments[0]);
   if(value===undefined)dynamic.push({...location(sf,n),expression:n.arguments[0]?.getText(sf)});
   else if(!dict.has(value)&&!semantic.has(value))missing.push({...location(sf,n),source:value});
  }
  if(ts.isJsxText(n)&&n.text.trim())jsxText.push({...location(sf,n),source:n.text.trim()});
  if(file.endsWith('/actors.ts')&&ts.isPropertyAssignment(n)&&n.name.getText(sf)==='summary'){
   const inspect=expr=>{const value=literal(expr);if(value!==undefined&&!semantic.has(value))actorUnmapped.push({...location(sf,expr),source:value});else if(ts.isConditionalExpression(expr)){inspect(expr.whenTrue);inspect(expr.whenFalse);}};
   inspect(n.initializer);
  }
 });
}
fs.mkdirSync('audit-results',{recursive:true});
const report={catalogEntries:semantic.size,legacyKeys:dict.size,missingLiteralSites:missing,dynamicSites:dynamic,rawJsxTextSites:jsxText,unmappedActorSummaries:actorUnmapped};
fs.writeFileSync('audit-results/localization.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({catalogEntries:semantic.size,legacyKeys:dict.size,missingLiteralSites:missing.length,dynamicSites:dynamic.length,rawJsxTextSites:jsxText.length,unmappedActorSummaries:actorUnmapped.length},null,2));
// Legacy findings are an inventory, not yet a clean baseline. New semantic news coverage is strict.
if(actorUnmapped.length)process.exitCode=1;
