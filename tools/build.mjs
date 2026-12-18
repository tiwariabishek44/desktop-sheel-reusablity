import {cp,mkdir,rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const project=fileURLToPath(new URL('../',import.meta.url));
const dist=project+'dist/';
await rm(dist,{recursive:true,force:true});await mkdir(dist,{recursive:true});
await cp(project+'index.html',dist+'index.html');await cp(project+'src',dist+'src',{recursive:true});await cp(project+'public/assets',dist+'assets',{recursive:true});
console.log('Built static standalone output in dist/');
