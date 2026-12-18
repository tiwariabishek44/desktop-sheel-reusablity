import { test,expect } from '@playwright/test';
const server='http://127.0.0.1:4176';

for(const [path,app,title,content] of [
  ['/','notes','Notes','Note'],
  ['/workspace/','notes','Notes','Note'],
  ['/workspace/studio/','journal','Journal','Note'],
  ['/workspace/integration/','task-board','Task Board','Outline next project'],
] as const){
  test('static hosting: direct hash launch and refresh at '+path,async({page})=>{
    const errors:string[]=[],external:string[]=[],failed:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(!r.url().startsWith(server+'/'))external.push(r.url());});
    page.on('response',r=>{if(r.status()>=400)failed.push(r.url());});
    const response=await page.goto(server+path+'#app/'+app);
    expect(response?.status()).toBe(200);
    expect(response?.headers()['content-security-policy']).toContain("connect-src 'none'");
    const frame=page.getByRole('dialog',{name:title+' window'});
    await expect(frame).toBeVisible();
    if(app==='task-board')await expect(frame.getByRole('button',{name:content})).toBeVisible();
    else await expect(frame.getByRole('textbox',{name:content})).toBeVisible();
    await page.reload();await expect(frame).toBeVisible();
    if(app==='task-board')await expect(frame.getByRole('button',{name:content})).toBeVisible();
    else await expect(frame.getByRole('textbox',{name:content})).toBeVisible();
    expect(errors).toEqual([]);expect(external).toEqual([]);expect(failed).toEqual([]);
  });
}
test('static files have correct caching/MIME; missing assets do not return index HTML',async({request})=>{
  const r=await request.get(server+'/workspace');
  expect(r.url()).toBe(server+'/workspace/');expect(r.headers()['cache-control']).toBe('no-cache');
  const html=await r.text();const asset=html.match(/src="\.\/(assets\/[^"]+\.js)"/)?.[1];
  expect(asset).toBeTruthy();
  const js=await request.get(server+'/workspace/'+asset);
  expect(js.status()).toBe(200);expect(js.headers()['content-type']).toContain('text/javascript');
  expect(js.headers()['cache-control']).toContain('immutable');expect(js.headers()['x-content-type-options']).toBe('nosniff');
  const notices=await request.get(server+'/workspace/THIRD-PARTY-NOTICES.txt');
  expect(notices.status()).toBe(200);expect(await notices.text()).toContain('Nepali Date Utils');
  const wallpaper=await request.get(server+'/workspace/assets/wallpaper.jpg');
  expect(wallpaper.headers()['content-type']).toBe('image/jpeg');expect(wallpaper.headers()['cache-control']).toBe('no-cache');
  for(const path of ['/workspace/assets/missing.js','/workspace/missing-route','/workspace/package.json','/workspace/.env','/workspace/assets/']){
    const bad=await request.get(server+path);expect(bad.status()).toBeGreaterThanOrEqual(400);expect(bad.headers()['content-type']).toContain('text/plain');
  }
});
