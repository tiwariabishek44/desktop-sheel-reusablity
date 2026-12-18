import {test,expect} from '@playwright/test';
import type {Page} from '@playwright/test';
const dock=(page:Page,id:string)=>page.locator('#app-dock [data-app-id="'+id+'"]');
const frame=(page:Page,id:string)=>page.locator('.app-window[data-app-id="'+id+'"]');
test('keyboard opens, minimizes, restores and closes a pinned app with predictable focus',async({page})=>{
  await page.goto('/');
  const notes=dock(page,'notes');await notes.focus();await page.keyboard.press('Enter');
  const app=frame(page,'notes');await expect(app).toBeFocused();
  await page.keyboard.press('Tab');await expect(app.getByRole('button',{name:'Maximize Notes'})).toBeFocused();
  await page.keyboard.press('Tab');await expect(app.getByRole('button',{name:'Minimize Notes'})).toBeFocused();
  await page.keyboard.press('Enter');await expect(app).toBeHidden();await expect(notes).toBeFocused();
  await page.keyboard.press('Enter');await expect(app).toBeFocused();
  await page.keyboard.press('Escape');await expect(app).toHaveCount(0);await expect(notes).toBeFocused();
});
test('explorer keyboard Escape returns to launcher; unpinned close returns to explorer',async({page})=>{
  await page.goto('http://127.0.0.1:4174/');
  const trigger=page.getByRole('button',{name:'Explore apps',exact:true});
  await trigger.focus();await page.keyboard.press('Enter');
  const explorer=page.locator('#app-explorer-dialog');await expect(explorer).toBeVisible();
  await expect(explorer.getByRole('button',{name:'Close Explore apps'})).toBeFocused();
  await page.keyboard.press('Escape');await expect(explorer).toBeHidden();await expect(trigger).toBeFocused();
  await page.keyboard.press('Enter');await explorer.getByRole('button',{name:'Open Numbers'}).focus();await page.keyboard.press('Enter');
  const numbers=frame(page,'numbers');await expect(numbers).toBeFocused();
  await page.keyboard.press('Escape');await expect(numbers).toHaveCount(0);await expect(trigger).toBeFocused();
});
test('keyboard focus of another visible window raises its layer and updates route',async({page})=>{
  await page.goto('/');
  await dock(page,'notes').click();await expect(frame(page,'notes').getByRole('textbox')).toBeVisible();
  await dock(page,'calculator').click();await expect(frame(page,'calculator').locator('.calc-display')).toBeVisible();
  await frame(page,'notes').getByRole('textbox').focus();
  await expect(dock(page,'notes')).toHaveAttribute('aria-pressed','true');
  await expect(page).toHaveURL(/#app\/notes$/);
  expect(Number(await frame(page,'notes').evaluate(e=>e.style.zIndex))).toBeGreaterThan(Number(await frame(page,'calculator').evaluate(e=>e.style.zIndex)));
});
