import {test,expect} from '@playwright/test';

const openingRoster={
 'mara-voss':'mara-voss','daniel-crow':'daniel-crow','anna-lane':'anna-lane','hiroshi-tanaka':'hiroshi-tanaka','inspector-ramos':'inspector-ramos','lena-orlova':'lena-orlova','northstar-director':'eleanor-ward','frontier-director':'adrian-keller'
};
for(const width of [390,1440]){
 test('F7C character dossiers '+width+'px',async({page},info)=>{
  await page.setViewportSize({width,height:width===390?844:1000});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>localStorage.setItem('popoly-tech-dominion-locale','en'));
  await page.goto('/');
  await page.getByTestId('start-campaign').click();
  await page.getByRole('button',{name:'Character dossiers',exact:true}).click();
  const roster=page.getByTestId('character-dossiers'),detail=page.getByTestId('character-detail');
  await expect(roster.locator('.pop-character-roster button')).toHaveCount(8);
  for(const [character,art] of Object.entries(openingRoster)){
   const button=page.getByTestId('character-'+character);
   await button.click();
   await expect(button).toHaveAttribute('aria-pressed','true');
   const image=detail.locator('[data-art="'+art+'"] img');
   await image.scrollIntoViewIfNeeded();
   await expect.poll(()=>image.evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
   await expect(detail).toContainText('Known priorities');
   await expect(detail).not.toContainText('relationshipScore');
  }
  await page.getByTestId('character-lena-orlova').focus();
  await page.keyboard.press('Enter');
  await expect(detail).toContainText('Lena Orlova');
  await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(2);
  await detail.screenshot({path:info.outputPath('f7c-lena-'+width+'.png'),animations:'disabled'});
  await page.getByTestId('character-daniel-crow').click();
  await detail.locator('img').scrollIntoViewIfNeeded();
  await expect.poll(()=>detail.locator('img').evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
  await detail.screenshot({path:info.outputPath('f7c-daniel-'+width+'.png'),animations:'disabled'});
 });
}
