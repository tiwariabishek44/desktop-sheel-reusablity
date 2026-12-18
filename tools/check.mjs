import {readdir,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
const root=new URL('../',import.meta.url);const src=new URL('src/',root);
async function files(dir){let result=[];for(const entry of await readdir(dir,{withFileTypes:true})){const p=resolve(typeof dir==='string'?dir:dir.pathname,entry.name);if(entry.isDirectory())result.push(...await files(p));else result.push(p);}return result;}
const paths=(await files(src)).filter(x=>x.endsWith('.js')||x.endsWith('.css'));for(const p of paths){const content=await readFile(p,'utf8');if(/\b(firebase|cloudflare|dentmitra|sajilo|clinicSession|NEXT_PUBLIC_)\b|\/v1\//i.test(content))throw new Error('Inherited domain/infrastructure reference: '+p);if(p.endsWith('.js')){const check=spawnSync(process.execPath,['--check',p],{stdio:'inherit'});if(check.status!==0)process.exit(check.status??1);}}console.log('Syntax and runtime dependency checks passed ('+paths.length+' source files).');
