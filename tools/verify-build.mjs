import { readdir, readFile, stat } from 'node:fs/promises';
import { join, resolve, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';

const profiles = [
  ['dist',['Notes','Calendar','Calculator'],['TaskBoard']],
  ['dist-studio',['Notes','Calendar','Calculator'],['TaskBoard']],
  ['dist-integration',['Notes','Calculator','TaskBoard'],['Calendar']],
];
async function files(root,dir=root) {
  const result=[];
  for(const item of await readdir(dir,{withFileTypes:true})){
    const path=join(dir,item.name);
    if(item.isSymbolicLink())throw new Error('Unexpected symlink in output: '+path);
    if(item.isDirectory())result.push(...await files(root,path));
    else if(item.isFile())result.push(relative(root,path).split(sep).join('/'));
  }
  return result.sort();
}
for(const [dir,expected,excluded] of profiles){
  const root=resolve(dir), paths=await files(root);
  if(!paths.includes('index.html')||!paths.includes('THIRD-PARTY-NOTICES.txt'))throw new Error(dir+': missing index or runtime notices');
  for(const path of paths){
    if(path!=='THIRD-PARTY-NOTICES.txt'&&!/\.(html|js|css|jpg|jpeg|png|webp|svg|avif|woff2?)$/i.test(path))throw new Error(dir+': unexpected file '+path);
    if(path.split('/').some(segment=>segment.startsWith('.')))throw new Error(dir+': hidden file '+path);
  }
  const html=await readFile(join(root,'index.html'),'utf8');
  const linked=[...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(m=>m[1]);
  if(!linked.some(p=>/^\.\/assets\/.+\.js$/.test(p)))throw new Error(dir+': missing relative JS entry');
  for(const url of linked){
    if(!/^\.\/assets\/[\w.-]+$/.test(url)||!(await stat(join(root,url))).isFile())throw new Error(dir+': invalid entry asset '+url);
  }
  for(const app of expected)if(!paths.some(p=>new RegExp('^assets/'+app+'-[\\w-]+\\.js$').test(p)))throw new Error(dir+': missing '+app+' chunk');
  for(const app of excluded)if(paths.some(p=>new RegExp('^assets/'+app+'-[\\w-]+\\.js$').test(p)))throw new Error(dir+': included unrelated '+app+' chunk');
  const hash=createHash('sha256');let size=0;
  for(const p of paths){const content=await readFile(join(root,p));size+=content.length;hash.update(p+'\0');hash.update(content);}
  console.log(dir+': '+paths.length+' files, '+size+' bytes; relative assets/profile isolation passed; SHA-256 '+hash.digest('hex'));
}
