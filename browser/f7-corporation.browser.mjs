import {test,expect} from '@playwright/test';

for(const width of [390,1440]){
 test('F7E corporate empire '+width+'px',async({page},info)=>{
  await page.setViewportSize({width,height:width===390?844:1000});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>localStorage.setItem('popoly-tech-dominion-locale','en'));
  await page.goto('/');
  await page.getByTestId('start-campaign').click();
  await page.getByTestId((width<=820?'mobile-':'')+'nav-corporation').click();
  const hero=page.getByTestId('empire-hero');
  await hero.scrollIntoViewIfNeeded();
  await expect.poll(()=>hero.locator('img').evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
  await expect(hero).toContainText('Meridian Group');
  await expect(hero).toContainText('Consolidated cash — not pooled');
  await expect(page.getByTestId('empire-link-nodeworks')).toHaveAttribute('data-controlled','true');
  await page.screenshot({path:info.outputPath('f7e-empire-'+width+'.png'),animations:'disabled'});
  for(const id of ['empire-structure','empire-ownership','empire-board','empire-assets','empire-acquisitions','empire-commercial','empire-treasury']){
   const jump=page.getByTestId('jump-'+id);await jump.focus();await page.keyboard.press('Enter');
   const section=page.getByTestId('empire-section-'+id);
   await expect(section).toHaveCount(1);
   await expect(section).toBeFocused();
   expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(2);
   await section.getByRole('button',{name:'Return to corporate sections',exact:true}).click();
   await expect(page.locator('#empire-navigation')).toBeFocused();
  }
  await page.getByTestId('empire-link-nodeworks').click();
  await expect(page.getByTestId('empire-section-empire-ownership')).toBeFocused();
  const register=page.getByTestId('corporate-ownership');
  await expect(register).toHaveCount(1);
  await expect(register).toContainText('Equity stake');
  await expect(register).toContainText('Voting rights');
  await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
  await register.locator('.pop-ownership-bar').scrollIntoViewIfNeeded();
  await page.screenshot({path:info.outputPath('f7e-register-'+width+'.png'),animations:'disabled'});
 });
}
