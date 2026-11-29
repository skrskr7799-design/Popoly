import {test,expect} from '@playwright/test';

for(const width of [390,1440]){
 test('F7F world bulletin and execution '+width+'px',async({page},info)=>{
  await page.setViewportSize({width,height:width===390?844:1000});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>localStorage.setItem('popoly-tech-dominion-locale','en'));
  await page.goto('/');
  await page.getByTestId('start-campaign').click();
  await page.getByTestId((width<=820?'mobile-':'')+'nav-events').click();
  const desk=page.getByTestId('world-desk');
  await desk.scrollIntoViewIfNeeded();
  await expect.poll(()=>desk.locator('img').evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
  await expect(page.getByTestId('world-news')).toContainText('No published reports yet.');
  await page.screenshot({path:info.outputPath('f7f-world-'+width+'.png'),animations:'disabled'});
  for(const id of ['world-decisions','world-news','event-chronicle','campaign-identity']){
   const jump=page.getByTestId('world-jump-'+id);await jump.focus();await page.keyboard.press('Enter');
   await expect(page.locator('#'+id)).toBeFocused();
  }
  await page.getByTestId('chronicle-filter-supply').click();
  await expect(page.getByTestId('chronicle-filter-supply')).toHaveAttribute('aria-pressed','true');
  await page.getByTestId('chronicle-filter-all').click();
  await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(2);
  await page.getByTestId('review-turn').click();
  await page.getByTestId('confirm-turn').click();
  for(const month of [1,2,3]){
   await expect(page.getByTestId('pulse-month')).toHaveAttribute('data-month',String(month));
   await expect(page.getByTestId('pulse-month').locator('[aria-current="step"]')).toHaveCount(1);
   const art=page.locator('.pop-world-phase img');
   await art.scrollIntoViewIfNeeded();
   await expect.poll(()=>art.evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
   await page.locator('.pop-world-phase').screenshot({path:info.outputPath('f7f-phase-'+month+'-'+width+'.png'),animations:'disabled'});
   await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
   await page.getByTestId('advance-month').click();
  }
  await expect(page.getByTestId('current-quarter')).toHaveText('Q2 · 2035');
 });
}
