#!/usr/bin/env node
/*
 * Patch Devin Desktop webapp i18n strings in-place.
 * The translation map is keyed by SHA256(source string), so this repository
 * does not need to distribute proprietary source-language resources.
 */
const fs=require('fs');
const path=require('path');
const crypto=require('crypto');
const parser=require('@babel/parser');
const traverse=require('@babel/traverse').default;
const gen=require('@babel/generator').default;
const t=require('@babel/types');

function usage(){
 console.error(`Usage: node scripts/patch-devin-i18n.js --bundle /path/to/chunk-entry-host-standalone-*.js [options]

Options:
  --map /path/to/zh-CN.entries.json    Translation map (default: ../dist/zh-CN.entries.json)
  --dry-run                           Analyze and report without writing
  --no-backup                         Do not create a backup (not recommended)
  --help                              Show this help
`);
 process.exit(1);
}
const args=process.argv.slice(2);
function opt(name){const i=args.indexOf(name);return i>=0?args[i+1]:undefined}
if(args.includes('--help')||args.length===0)usage();
const bundle=opt('--bundle');
if(!bundle||!fs.existsSync(bundle)){console.error('Missing or invalid --bundle path');usage()}
const mapFile=opt('--map')||path.join(__dirname,'..','dist','zh-CN.entries.json');
const dryRun=args.includes('--dry-run');
const noBackup=args.includes('--no-backup');
const mapData=JSON.parse(fs.readFileSync(mapFile,'utf8'));
if(![1,2].includes(mapData.format))throw new Error('Unsupported translation map format');
let translations=mapData.translations||{};
let entries=mapData.entries||null;
if(entries){
 translations={};
 for(const e of Object.values(entries))if(e&&e.hash&&e.zh&&!(e.hash in translations))translations[e.hash]=e.zh;
}
const sha256=s=>crypto.createHash('sha256').update(s,'utf8').digest('hex');
const src=fs.readFileSync(bundle,'utf8');
const ast=parser.parse(src,{sourceType:'module',plugins:['importMeta']});
const defs=new Map();
const objectExpressions=[];
function addDef(name,node){(defs.get(name)||defs.set(name,[]).get(name)).push(node)}
function literalValue(node){
 if(t.isStringLiteral(node))return node.value;
 if(t.isTemplateLiteral(node)&&node.expressions.length===0)return node.quasis[0].value.cooked;
 if(t.isNumericLiteral(node))return String(node.value);
 if(t.isBooleanLiteral(node))return String(node.value);
 if(t.isNullLiteral(node))return null;
 if(t.isCallExpression(node)&&t.isMemberExpression(node.callee)&&t.isIdentifier(node.callee.object,{name:'JSON'})&&t.isIdentifier(node.callee.property,{name:'parse'})&&node.arguments.length===1){
  const s=literalValue(node.arguments[0]);if(typeof s==='string'){try{return JSON.parse(s)}catch{}}
 }
 return undefined;
}
traverse(ast,{
 ObjectExpression(p){objectExpressions.push(p.node)},
 VariableDeclarator(p){const {id,init}=p.node;if(t.isIdentifier(id)&&init&&(t.isObjectExpression(init)||t.isArrayExpression(init)||literalValue(init)!==undefined))addDef(id.name,init)},
 AssignmentExpression(p){const {left,right}=p.node;if(t.isIdentifier(left)&&(t.isObjectExpression(right)||t.isArrayExpression(right)||literalValue(right)!==undefined))addDef(left.name,right)}
});
function findDef(name,useStart){
 const a=defs.get(name);if(!a)return undefined;
 let best;for(const n of a)if((n.start??0)<useStart&&(!best||(n.start??0)>(best.start??0)))best=n;
 return best||a[a.length-1];
}
function keyName(k){return t.isIdentifier(k)?k.name:t.isStringLiteral(k)?k.value:undefined}
function directKeys(obj){return new Set(obj.properties.filter(p=>t.isObjectProperty(p)).map(p=>keyName(p.key)).filter(Boolean))}
function findRoot(required){
 return objectExpressions.find(obj=>required.every(k=>directKeys(obj).has(k)));
}
function isLeaf(node){
 if(t.isStringLiteral(node))return true;
 if(t.isTemplateLiteral(node)&&node.expressions.length===0)return true;
 if(t.isIdentifier(node)){const d=findDef(node.name,node.start??0);return d&&typeof literalValue(d)==='string'}
 return false;
}
function leafValue(node){
 if(t.isStringLiteral(node))return node.value;
 if(t.isTemplateLiteral(node)&&node.expressions.length===0)return node.quasis[0].value.cooked;
 if(t.isIdentifier(node)){const d=findDef(node.name,node.start??0);return literalValue(d)}
 return undefined;
}
function collect(node,prefix,out,seen){
 if(!node)return;
 if(t.isCallExpression(node)&&t.isMemberExpression(node.callee)&&t.isIdentifier(node.callee.object,{name:'JSON'})&&t.isIdentifier(node.callee.property,{name:'parse'})&&node.arguments.length===1){
  const arg=node.arguments[0],sv=literalValue(arg);
  if(typeof sv==='string'){try{out.push({kind:'json',path:prefix,value:sv,object:JSON.parse(sv),start:arg.start,end:arg.end});return}catch{}}
 }
 if(isLeaf(node)){
  const v=leafValue(node);if(typeof v==='string')out.push({kind:'leaf',path:prefix,value:v,start:node.start,end:node.end});
  return;
 }
 if(t.isIdentifier(node)){
  if(seen.has(node.name))return;
  const d=findDef(node.name,node.start??0);
  if(d){seen.add(node.name);collect(d,prefix,out,seen);seen.delete(node.name)}
  return;
 }
 if(t.isObjectExpression(node)){
  for(const p of node.properties){
   if(t.isObjectProperty(p)){
    const k=keyName(p.key);if(k===undefined)continue;
    collect(p.value,prefix?prefix+'.'+k:k,out,new Set(seen));
   }else if(t.isSpreadElement(p))collect(p.argument,prefix,out,new Set(seen));
  }
  return;
 }
 if(t.isArrayExpression(node))node.elements.forEach((el,i)=>el&&collect(el,prefix?prefix+'.'+i:String(i),out,new Set(seen)));
}
const translationRoot=findRoot(['adminPromotionOwner','chatgptPlanCta']);
const reviewRoot=findRoot(['checkDetails','jobProgress']);
if(!translationRoot)throw new Error('Could not locate translation resource object. This Devin version may have changed.');
if(!reviewRoot)console.warn('Warning: could not locate review resource object; continuing without it.');
function placeholders(s){return (s.match(/\{\{[^{}]+\}\}/g)||[]).sort().join('\u0001')}
function tags(s){return (s.match(/<\/?[A-Za-z][^<>]{0,300}>/g)||[]).sort().join('\u0001')}
function translateValue(v,ns,path){
 const h=sha256(v);
 let out;
 if(entries){
  const key=ns+':'+path;
  const exact=entries[key];
  if(exact&&exact.hash===h)out=exact.zh;
 }
 if(typeof out!=='string')out=translations[h];
 if(typeof out!=='string')return {value:v,translated:false};
 if(placeholders(out)!==placeholders(v)||tags(out)!==tags(v))return {value:v,translated:false,invalid:true};
 return {value:out,translated:true};
}
function transform(x,stats,ns,prefix){
 if(typeof x==='string'){
  const r=translateValue(x,ns,prefix);
  if(r.translated)stats.translated++;else stats.untranslated++;
  if(r.invalid)stats.invalid++;
  return r.value;
 }
 if(Array.isArray(x))return x.map((v,i)=>transform(v,stats,ns,prefix?prefix+'.'+i:String(i)));
 if(x&&typeof x==='object'){
  const o={};
  for(const [k,v]of Object.entries(x))o[k]=transform(v,stats,ns,prefix?prefix+'.'+k:k);
  return o;
 }
 return x;
}
const units=[];
for(const [ns,root]of [['translation',translationRoot],['review',reviewRoot]]){
 if(!root)continue;
 const arr=[];collect(root,'',arr,new Set());
 for(const u of arr)units.push({...u,ns});
}
const unique=new Map();
for(const u of units){
 const id=u.start+':'+u.end;
 if(!unique.has(id))unique.set(id,u);
}
const finalUnits=[...unique.values()];
const all=[];const stats={units:finalUnits.length,translated:0,untranslated:0,invalid:0,replacements:0};
for(const u of finalUnits){
 if(u.kind==='leaf'){
  const r=translateValue(u.value,u.ns,u.path);
  if(r.translated)stats.translated++;else stats.untranslated++;
  if(r.invalid)stats.invalid++;
  all.push({start:u.start,end:u.end,replacement:JSON.stringify(r.value)});
 }else if(u.kind==='json'){
  all.push({start:u.start,end:u.end,replacement:JSON.stringify(JSON.stringify(transform(u.object,stats,u.ns,u.path)))});
 }
}
all.sort((a,b)=>a.start-b.start);
for(let i=1;i<all.length;i++)if(all[i].start<all[i-1].end)throw new Error('Internal error: overlapping replacement at '+all[i].start);
all.sort((a,b)=>b.start-a.start);
let out=src;
for(const r of all)out=out.slice(0,r.start)+r.replacement+out.slice(r.end);
stats.replacements=all.length;
try{parser.parse(out,{sourceType:'module',plugins:['importMeta']})}catch(e){throw new Error('Patched bundle would be invalid JavaScript: '+e.message)}
console.log(JSON.stringify({bundle,mapFile,testedDevinVersion:mapData.testedDevinVersion,...stats,dryRun},null,2));
if(dryRun)process.exit(0);
const stamp=new Date().toISOString().replace(/[-:T]/g,'').slice(0,14);
if(!noBackup){
 const backup=bundle+'.bak-before-zh-'+stamp;
 fs.copyFileSync(bundle,backup);
 console.log('Backup written:',backup);
}
const tmp=bundle+'.tmp-zh-'+process.pid;
fs.writeFileSync(tmp,out);
fs.renameSync(tmp,bundle);
console.log('Patched successfully. Restart Devin Desktop to apply.');
