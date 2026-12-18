import { expect,test } from '@playwright/test';
import type { Page,Locator } from '@playwright/test';
const dock=(page:Page,id:string)=>page.locator('#app-dock [data-app-id="'+id+'"]');
const frame=(page:Page,id:string)=>page.locator('.app-window[data-app-id="'+id+'"]');
const open=async(page:Page,id:string)=>{await dock(page,id).click();await expect(frame(page,id)).toBeVisible();};
const bbox=async(l:Locator)=>{const b=await l.boundingBox();if(!b)throw Error('Missing bounding box');return b;};
test.beforeEach(async({page})=>{await page.goto('/');await expect(dock(page,'notes')).toBeVisible();});
test('home, local assets, status, calendars, explorer and no external traffic',async({page})=>{
  const errors:string[]=[],external:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:4173/'))external.push(r.url());});
  await page.reload();await expect(page.locator('.wallpaper')).toBeVisible();
  expect(await page.locator('.wallpaper').evaluate(el=>(el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('#app-dock [data-app-id]')).toHaveCount(3);
  await expect(page.locator('#nepali-calendar-grid [role=gridcell]')).toHaveCount(42);
  await expect(page.locator('#gregorian-calendar-grid [role=gridcell]')).toHaveCount(42);
  await expect(page.locator('#local-clock-time')).not.toBeEmpty();
  const bs=await page.locator('#nepali-month-title').innerText();
  await page.locator('#bs-month-next').click();await expect(page.locator('#nepali-month-title')).not.toHaveText(bs);
  await page.locator('#bs-month-prev').click();await expect(page.locator('#nepali-month-title')).toHaveText(bs);
  const ad=await page.locator('#gregorian-month-title').innerText();
  await page.locator('#ad-month-prev').click();await expect(page.locator('#gregorian-month-title')).not.toHaveText(ad);
  await page.locator('#ad-month-next').click();await expect(page.locator('#gregorian-month-title')).toHaveText(ad);
  await page.getByRole('button',{name:'Explore apps',exact:true}).click();
  await expect(page.locator('#app-explorer-dialog')).toBeVisible();await expect(page.locator('.app-explorer-card')).toHaveCount(3);
  await page.locator('#app-explorer-dialog').getByRole('button',{name:'Open Calendar'}).click();await expect(frame(page,'calendar')).toBeVisible();
  expect(errors).toEqual([]);expect(external).toEqual([]);
});
test('single instance, z-order, minimize, home, restore and close',async({page})=>{
  await open(page,'notes');await open(page,'calculator');
  expect(Number(await frame(page,'calculator').evaluate(e=>e.style.zIndex))).toBeGreaterThan(Number(await frame(page,'notes').evaluate(e=>e.style.zIndex)));
  await open(page,'notes');await expect(frame(page,'notes')).toHaveCount(1);
  expect(Number(await frame(page,'notes').evaluate(e=>e.style.zIndex))).toBeGreaterThan(Number(await frame(page,'calculator').evaluate(e=>e.style.zIndex)));
  await frame(page,'notes').getByRole('textbox',{name:'Note'}).fill('Keep this in memory');
  await frame(page,'notes').getByRole('button',{name:'Minimize Notes'}).click();await expect(frame(page,'notes')).toBeHidden();
  await expect(dock(page,'notes')).toHaveClass(/is-running/);
  await open(page,'notes');await expect(frame(page,'notes').getByRole('textbox')).toHaveValue('Keep this in memory');
  await page.getByRole('link',{name:'Workspace home'}).click();
  await expect(frame(page,'notes')).toBeHidden();await expect(frame(page,'calculator')).toBeHidden();
  await open(page,'notes');await expect(frame(page,'notes').getByRole('textbox')).toHaveValue('Keep this in memory');
  await frame(page,'notes').getByRole('button',{name:'Keep note'}).click();
  await frame(page,'notes').getByRole('button',{name:'Close Notes'}).click();await expect(frame(page,'notes')).toHaveCount(0);
  await open(page,'notes');await expect(frame(page,'notes').getByRole('textbox')).toHaveValue('');
});
test('unsaved notes guard, cancellation and confirmation',async({page})=>{
  await open(page,'notes');await frame(page,'notes').getByRole('textbox').fill('unsaved');
  page.once('dialog',d=>d.dismiss());await frame(page,'notes').getByRole('button',{name:'Close Notes'}).click();await expect(frame(page,'notes')).toBeVisible();
  page.once('dialog',d=>d.accept());await page.keyboard.press('Escape');await expect(frame(page,'notes')).toHaveCount(0);
});
test('calculator and app state after minimization',async({page})=>{
  await open(page,'calculator');const calc=frame(page,'calculator');
  for(const key of ['7','×','8','='])await calc.getByRole('button',{name:key,exact:true}).click();
  await expect(calc.locator('.calc-display')).toHaveText('56');
  await calc.getByRole('button',{name:'Minimize Calculator'}).click();await open(page,'calculator');
  await expect(calc.locator('.calc-display')).toHaveText('56');
});
test('hash routes, browser back and forward',async({page})=>{
  await open(page,'notes');await expect(page).toHaveURL(/#app\/notes$/);
  await open(page,'calendar');await expect(page).toHaveURL(/#app\/calendar$/);
  await page.goBack();await expect(dock(page,'notes')).toHaveAttribute('aria-pressed','true');
  await page.goForward();await expect(dock(page,'calendar')).toHaveAttribute('aria-pressed','true');
  await page.goto('/#app/calculator');await expect(frame(page,'calculator')).toBeVisible();
  await page.goto('/#app/unknown');await expect(page).toHaveURL(/#home$/);
});
test('drag without jump, maximize and restore, drag from maximized',async({page})=>{
  await open(page,'calculator');const calc=frame(page,'calculator');
  const before=await bbox(calc),title=await bbox(calc.locator('.window-titlebar'));
  const x=title.x+title.width*.65,y=title.y+title.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+90,y+50,{steps:8});await page.mouse.up();
  const moved=await bbox(calc);expect(Math.abs(moved.x-before.x-90)).toBeLessThan(3);expect(Math.abs(moved.y-before.y-50)).toBeLessThan(3);
  await calc.getByRole('button',{name:'Maximize Calculator'}).click();await expect(calc).toHaveClass(/is-maximized/);
  await calc.getByRole('button',{name:'Restore Calculator'}).click();expect(Math.abs((await bbox(calc)).x-moved.x)).toBeLessThan(3);
  await calc.getByRole('button',{name:'Maximize Calculator'}).click();
  const max=await bbox(calc.locator('.window-titlebar'));await page.mouse.move(max.x+max.width*.6,max.y+21);await page.mouse.down();await page.mouse.move(max.x+max.width*.6-100,max.y+101,{steps:8});await page.mouse.up();
  await expect(calc).not.toHaveClass(/is-maximized/);expect((await bbox(calc)).width).toBeLessThan(700);
});
for(const edge of ['n','s','e','w','nw','ne','sw','se']){
  test('resize '+edge+' edge',async({page})=>{
    await open(page,'calculator');const calc=frame(page,'calculator'),before=await bbox(calc);
    const handle=await bbox(calc.locator('[data-edge='+edge+']')),x=handle.x+handle.width/2,y=handle.y+handle.height/2;
    const dx=edge.includes('e')?55:edge.includes('w')?-55:0, dy=edge.includes('s')?40:edge.includes('n')?-40:0;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:8});await page.mouse.up();
    const after=await bbox(calc);expect(Math.abs(after.width-before.width)+Math.abs(after.height-before.height)).toBeGreaterThan(20);
  });
}
test('fullscreen enters, exits and restores geometry',async({page})=>{
  await open(page,'calculator');const calc=frame(page,'calculator'),before=await bbox(calc);
  const toggle=page.locator('#fullscreen-toggle');await expect(toggle).toBeEnabled();
  await toggle.click();await expect(toggle).toHaveAttribute('aria-pressed','true');
  expect((await bbox(calc)).width).toBeGreaterThan(before.width);
  await page.evaluate(()=>document.exitFullscreen());await expect(toggle).toHaveAttribute('aria-pressed','false');
  expect(Math.abs((await bbox(calc)).width-before.width)).toBeLessThan(3);
});
test('small viewports retain a usable dock and window controls',async({page})=>{
  await page.setViewportSize({width:390,height:844});await open(page,'calculator');
  const box=await bbox(frame(page,'calculator'));expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(391);
  await frame(page,'calculator').getByRole('button',{name:'Close Calculator'}).click();await expect(frame(page,'calculator')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Explore apps'})).toBeVisible();
});
