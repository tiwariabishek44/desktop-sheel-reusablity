import {readdir,readFile,access} from 'node:fs/promises';
import {join,relative,resolve,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

const root=fileURLToPath(new URL('../',import.meta.url));
const forbidden=/\b(firebase|cloudflare|dentmitra|sajilo|clinicSession)\b|NEXT_PUBLIC_|\/v1\//i;
const blockedPackage=/^(?:firebase(?:\/|$)|@firebase\/|next(?:\/|$)|@next\/|@cloudflare\/|wrangler(?:\/|$))/i;
async function walk(dir){
  const result=[];
  for(const item of await readdir(dir,{withFileTypes:true})){
    const p=join(dir,item.name);
    if(item.isDirectory())result.push(...await walk(p));
    else if(item.isFile())result.push(p);
  }
  return result;
}
const source=await walk(join(root,'src'));
const files=source.filter(p=>/\.(tsx?|css|js)$/.test(p)&&!relative(root,p).startsWith('src'+sep+'vendor'+sep));
const shellRoot=join(root,'src','shell'),vendor=join(root,'src','vendor','nepali-date-utils');
function inside(path,base){return path===base||path.startsWith(base+sep);}
for(const path of files){
  const content=await readFile(path,'utf8');
  if(forbidden.test(content))throw new Error('Inherited infrastructure reference: '+relative(root,path));
  if(!inside(path,shellRoot))continue;
  if(/\[data-app-id=['"][a-z][a-z0-9-]*['"]\]/.test(content))throw new Error('Shell must not special-case demo IDs: '+relative(root,path));
  if(!/\.(tsx?|js)$/.test(path))continue;
  const ast=ts.createSourceFile(path,content,ts.ScriptTarget.Latest,true,path.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  const check=(value)=>{
    if(value.startsWith('.')){
      const target=resolve(dirname(path),value);
      if(!inside(target,shellRoot)&&!inside(target,vendor))throw Error('Shell import crosses module boundary: '+relative(root,path)+' → '+value);
    }else if(!/^(react|react-dom)(\/|$)/.test(value))throw Error('Unapproved shell import: '+relative(root,path)+' → '+value);
  };
  const visit=node=>{
    if((ts.isImportDeclaration(node)||ts.isExportDeclaration(node))&&node.moduleSpecifier&&ts.isStringLiteralLike(node.moduleSpecifier))check(node.moduleSpecifier.text);
    if(ts.isCallExpression(node)&&(node.expression.kind===ts.SyntaxKind.ImportKeyword||(ts.isIdentifier(node.expression)&&node.expression.text==='require'))){
      const arg=node.arguments[0];
      if(!arg||!ts.isStringLiteralLike(arg))throw Error('Nonliteral loader in shell: '+relative(root,path));
      check(arg.text);
    }
    ts.forEachChild(node,visit);
  };
  visit(ast);
}
const pkg=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
const lock=JSON.parse(await readFile(join(root,'package-lock.json'),'utf8'));
for(const name of [...Object.keys(pkg.dependencies??{}),...Object.keys(pkg.devDependencies??{}),...Object.keys(lock.packages??{}).map(p=>p.split('node_modules/').pop())]){
  if(blockedPackage.test(name))throw Error('Inherited infrastructure dependency: '+name);
}
for(const p of await walk(join(root,'public'))){
  if(!/\.(jpg|jpeg|png|webp|svg|avif|woff2?)$/i.test(p)||relative(root,p).split(sep).some(segment=>segment.startsWith('.')))throw Error('Unexpected public file: '+relative(root,p));
}
const prohibited=['.github/workflows','firebase.json','.firebaserc','next.config.js','next.config.mjs','next.config.ts','wrangler.toml','wrangler.json','wrangler.jsonc'];
for(const p of prohibited){
  try{await access(join(root,p));throw Error('Inherited workflow or deployment configuration: '+p);}
  catch(error){if(error.code!=='ENOENT')throw error;}
}
console.log('Standalone boundary check passed ('+files.length+' source files; import graph, dependency lockfile, public assets and no workflows).');
