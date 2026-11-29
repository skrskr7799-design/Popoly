import {test,expect} from '@playwright/test';

for(const width of [390,1440]){
 test('F7D market terminal '+width+'px',async({page},info)=>{
  await page.setViewportSize({width,height:width===390?844:1000});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>localStorage.setItem('popoly-tech-dominion-locale','en'));
  await page.goto('/');
  await page.getByTestId('start-campaign').click();
  await page.getByTestId((width<=820?'mobile-':'')+'nav-markets').click();
  const hero=page.getByTestId('market-terminal');
  await hero.scrollIntoViewIfNeeded();
  await expect.poll(()=>hero.locator('img').evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
  await expect(hero).toContainText('Market terminal');
  await expect(page.getByLabel('Current market indicators').locator('article')).toHaveCount(5);
  await page.screenshot({path:info.outputPath('f7d-terminal-'+width+'.png'),animations:'disabled'});
  for(const id of ['market-capital','market-energy','market-industry','market-institutions','market-intelligence','market-developments']){
   const jump=page.getByTestId('jump-'+id);
   await jump.focus();await page.keyboard.press('Enter');
   const section=page.getByTestId('terminal-section-'+id);
   await expect(section).toHaveCount(1);
   await expect(section).toBeFocused();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(2);
   await section.getByRole('button',{name:'Return to market sections',exact:true}).click();
   await expect(page.locator('#market-section-navigation')).toBeFocused();
  }
  await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
  await page.getByTestId('jump-market-intelligence').click();
  await expect(page.getByTestId('character-dossiers')).toBeVisible();
 });
}
