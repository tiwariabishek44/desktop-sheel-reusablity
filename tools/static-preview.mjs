/**
 * Local, production-like static hosting verifier, NOT a production web server.
 * Only fixed build folders are served; no source files, rewrites, or directory listing.
 */
import { createServer } from 'node:http';
import { stat,realpath } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { resolve,sep,extname } from 'node:path';

const port=Number(process.env.STATIC_PORT??4176);
if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('Invalid STATIC_PORT');
const mounts=[
  ['/workspace/integration/',resolve('dist-integration')],
  ['/workspace/studio/',resolve('dist-studio')],
  ['/workspace/',resolve('dist')],
  ['/',resolve('dist')],
];
const mime={'.txt':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.avif':'image/avif','.woff':'font/woff','.woff2':'font/woff2'};
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'";
function reply(res,status,body){res.statusCode=status;res.setHeader('Content-Type','text/plain; charset=utf-8');res.setHeader('Cache-Control','no-store');res.end(body);}
createServer(async(req,res)=>{
  res.setHeader('Content-Security-Policy',csp);
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  if(req.method!=='GET'&&req.method!=='HEAD'){res.setHeader('Allow','GET, HEAD');return reply(res,405,'Method not allowed');}
  try{
    const raw=(req.url??'/').split('?')[0];
    const pathname=decodeURIComponent(raw);
    if(!pathname.startsWith('/')||pathname.includes('\\')||pathname.includes('\0')||pathname.split('/').some(p=>p==='.'||p==='..'||p.startsWith('.')))return reply(res,400,'Invalid path');
    const slash=mounts.find(([prefix])=>prefix!=='/'&&pathname===prefix.slice(0,-1));
    if(slash){res.writeHead(308,{Location:slash[0],'Cache-Control':'no-store'});return res.end();}
    const [prefix,root]=mounts.find(([prefix])=>pathname.startsWith(prefix));
    const part=pathname.slice(prefix.length)||'index.html';
    const path=resolve(root,part);
    if(!path.startsWith(root+sep))return reply(res,403,'Forbidden');
    const type=mime[extname(path).toLowerCase()];
    if(!type)return reply(res,404,'Not found');
    const info=await stat(path);
    if(!info.isFile()||!(await realpath(path)).startsWith((await realpath(root))+sep))return reply(res,404,'Not found');
    res.setHeader('Content-Type',type);
    res.setHeader('Content-Length',info.size);
    res.setHeader('Cache-Control',/^assets\/[\w-]+-[\w-]{8}\.(?:js|css)$/.test(part)?'public, max-age=31536000, immutable':'no-cache');
    if(req.method==='HEAD')return res.end();
    const stream=createReadStream(path);stream.on('error',()=>res.destroy());stream.pipe(res);
  }catch(e){if(e.code==='ENOENT'||e.code==='ENOTDIR')return reply(res,404,'Not found');if(e instanceof URIError)return reply(res,400,'Invalid path');return reply(res,500,'Static preview error');}
}).listen(port,'127.0.0.1',()=>console.log('Local static preview: http://127.0.0.1:'+port+'/ (also /workspace/, /workspace/studio/, /workspace/integration/)'));
