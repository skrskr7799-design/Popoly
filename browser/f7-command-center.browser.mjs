import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
const installed=JSON.parse(readFileSync('src/game/art/assetAvailability.ts','utf8').match(/installedArt: readonly string\[\] = (\[[\s\S]*?\]);/)?.[1]??'[]');

for(const width of [390,1440]){
 test('F7B headquarters and regional network '+width+'px',async({page},info)=>{
  await page.setViewportSize({width,height:width===390?844:1000});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>localStorage.setItem('popoly-tech-dominion-locale','en'));
  await page.goto('/');
  const menu=page.locator('[data-art="main-menu"]');
  await expect(menu).toHaveAttribute('data-art-status',installed.length?'available':'fallback');
  if(installed.length)await expect.poll(()=>menu.locator('img').evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
  await page.screenshot({path:info.outputPath('f7b-menu-'+width+'.png'),animations:'disabled'});
  await page.getByTestId('start-campaign').click();
  const hq=page.getByTestId('headquarters-workspace'),art=hq.locator('[data-art="headquarters"]');
  await expect(hq).toBeVisible();
  await expect(art).toHaveAttribute('data-art-status',installed.length?'available':'fallback');
  if(installed.length)await expect.poll(()=>art.locator('img').evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
  await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
  await expect(page.getByTestId('regional-node-detail')).toContainText('Effective capacity');
  await page.getByTestId('command-mode-network').click();
  await expect(hq).toHaveAttribute('data-mode','network');
  await expect(page.locator('.pop-hq-hero')).toBeHidden();
  await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
  await expect(page.getByTestId('map-node-nodeworks')).toHaveAttribute('aria-pressed','true');
  await page.getByTestId('map-node-grid').click();
  await expect(page.getByTestId('map-node-grid')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.pop-region-map')).toHaveAttribute('data-selected-node','grid');
  await expect(page.getByTestId('regional-node-detail')).toContainText('Firm power headroom');
  const rival=page.getByTestId('map-node-kestrel');await rival.focus();await page.keyboard.press('Enter');
  await expect(rival).toHaveAttribute('aria-pressed','true');
  await expect(page.getByTestId('regional-node-detail')).toContainText('Intelligence signals');
  await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(2);
  await page.getByTestId('command-mode-network').scrollIntoViewIfNeeded();
  await page.screenshot({path:info.outputPath('f7b-network-'+width+'.png'),animations:'disabled'});
  await page.getByTestId('regional-workspace').screenshot({path:info.outputPath('f7b-map-detail-'+width+'.png'),animations:'disabled'});
  await page.getByTestId('command-mode-hq').click();
  await expect(page.locator('.pop-hq-hero')).toBeVisible();
  await expect(page.getByTestId('map-node-kestrel')).toHaveAttribute('aria-pressed','true');
  await page.getByTestId('regional-node-detail').getByRole('button',{name:'Open details'}).click();
  await expect(page.getByTestId((width<=820?'mobile-':'')+'nav-markets')).toHaveAttribute('aria-current','page');
  await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
 });
}
