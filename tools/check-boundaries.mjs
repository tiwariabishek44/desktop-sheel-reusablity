import {readdir,readFile,access} from 'node:fs/promises';
import {join} from 'node:path';
const root=new URL('../',import.meta.url);
const forbidden=/\b(firebase|cloudflare|dentmitra|sajilo|clinicSession|NEXT_PUBLIC_)\b|\/v1\//i;
async function walk(dir){
  let result=[];
  for(const item of await readdir(dir,{withFileTypes:true})){
    const p=join(dir,item.name);
    if(item.isDirectory()&&item.name!=='vendor')result.push(...await walk(p));
    else if(item.isFile()&&/\.(tsx?|css|js)$/.test(p))result.push(p);
  }
  return result;
}
const files=await walk(new URL('src/',root).pathname);
for(const path of files){
  if(forbidden.test(await readFile(path,'utf8')))throw new Error('Inherited infrastructure reference: '+path);
}
try {
  await access(new URL('.github/workflows/',root));
  throw new Error('No inherited or deployment workflows are allowed in this milestone.');
}catch(error){if(error.code!=='ENOENT')throw error;}
console.log('Standalone boundary check passed ('+files.length+' source files; no workflows).');
