import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));const dist=process.argv.includes('--dist');
const base=resolve(root,dist?'dist':'.');const port=Number(process.env.PORT||4282);const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.jpg':'image/jpeg','.webp':'image/webp'};
const server=createServer(async(req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; font-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
  try{const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);const valid=path==='/'||path==='/index.html'||/^\/(src|assets)\/[a-zA-Z0-9_./-]+$/.test(path);if(!valid||path.includes('..')){res.writeHead(404);return res.end('Not found');}
    const rel=path==='/'?'index.html':path.slice(1);const file=resolve(base,!dist&&rel.startsWith('assets/')?'public/'+rel:rel);if(!file.startsWith(base+sep)||!mime[extname(file)]){res.writeHead(404);return res.end('Not found');}
    const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)],'Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:bytes);
  }catch{res.writeHead(404);res.end('Not found');}
});server.listen(port,'127.0.0.1',()=>console.log('Standalone shell at http://127.0.0.1:'+port));
