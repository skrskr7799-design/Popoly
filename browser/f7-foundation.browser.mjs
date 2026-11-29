import {test,expect} from '@playwright/test';

for(const width of [320,375,390,768,1024,1440,1920]){
 test('F7A shell '+width+'px — responsive, keyboard and no accidental turn',async({page},info)=>{
  const locale=width===375||width===768||width===1440?'ru':'en';
  await page.setViewportSize({width,height:width<=820?844:1000});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(lang=>localStorage.setItem('popoly-tech-dominion-locale',lang),locale);
  await page.goto('/');
  await page.getByTestId('start-campaign').click();
  await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
  await expect(page.getByTestId('resource-ribbon').locator('.pop-turn-stat')).toHaveCount(6);
  const nav=page.getByTestId((width<=820?'mobile-':'')+'nav-command');
  await expect(nav).toHaveAttribute('aria-current','page');
  await expect(nav).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(2);
  await page.screenshot({path:info.outputPath('f7a-command-'+width+'-'+locale+'.png'),animations:'disabled'});
  const strategy=page.getByTestId((width<=820?'mobile-':'')+'nav-strategy');
  await strategy.focus();await page.keyboard.press('Enter');
  await expect(strategy).toHaveAttribute('aria-current','page');
  await expect(page.locator('#campaign-view-title')).toBeFocused();
  await page.getByTestId('review-turn').click();
  await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
  await expect(page.getByTestId('confirm-turn')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(2);
  await page.screenshot({path:info.outputPath('f7a-review-'+width+'-'+locale+'.png'),animations:'disabled'});
 });
}
