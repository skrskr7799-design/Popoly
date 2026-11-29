import {test,expect} from '@playwright/test';

for(const width of [320,390,768,1440,1920]){
 test('F7G responsive shell and workspaces '+width+'px',async({page},info)=>{
  test.setTimeout(90_000);
  const locale=width===390||width===1440?'ru':'en',mobile=width<=820;
  await page.setViewportSize({width,height:mobile?844:1000});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(lang=>localStorage.setItem('popoly-tech-dominion-locale',lang),locale);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  const start=page.getByTestId('start-campaign');
  await page.evaluate(()=>document.fonts.ready);
  await start.scrollIntoViewIfNeeded();
  // WebKit may still be settling a scroll after the actionability check.
  // Require a stable and hit-testable center across rendered frames.
  await expect.poll(()=>start.evaluate(async el=>{
   const sample=()=>{const b=el.getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2,scroll:window.scrollY};};
   const a=sample();
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const b=sample();
   const hit=document.elementFromPoint(b.x,b.y);
   return Math.abs(a.x-b.x)<.5&&Math.abs(a.y-b.y)<.5&&Math.abs(a.scroll-b.scroll)<.5&&Boolean(hit&&el.contains(hit));
  })).toBe(true);
  await start.click();
  await expect(start).toHaveCount(0);
  const quarter=page.getByTestId('current-quarter');
  await expect(quarter).toHaveText('Q1 · 2035');
  const skip=page.locator('.pop-skip-link');
  await skip.focus();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('#campaign-view-title')).toBeFocused();
  await expect(page.locator('.pop-experience')).toHaveAttribute('lang',locale);
  const ribbon=page.getByTestId('resource-ribbon');
  await expect(ribbon.locator('.pop-turn-stat')).toHaveCount(6);
  if(width<=520){
   const toggle=page.getByTestId('resource-disclosure');
   await expect(ribbon.locator('.pop-turn-stat:visible')).toHaveCount(3);
   await toggle.click();
   await expect(toggle).toHaveAttribute('aria-expanded','true');
   await expect(ribbon.locator('.pop-turn-stat:visible')).toHaveCount(6);
   await toggle.click();
   await expect(ribbon.locator('.pop-turn-stat:visible')).toHaveCount(3);
  }
  await expect(page.getByTestId('executive-rail')).toBeVisible();
  if(mobile){const labels=page.locator('.pop-mobile-nav button span');for(const label of await labels.all())expect(await label.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);}
  await expect(page.getByTestId('hq-revenue-history')).toHaveCount(0);
  const capture=async(name,hero)=>{
   await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
   await expect(page.locator(hero+' h2')).toBeVisible();
   await expect(page.locator(hero+' h2')).toBeInViewport();
   const art=page.locator(hero+' img').first();
   await expect(art).toBeVisible();
   await expect.poll(()=>art.evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
   await page.evaluate(()=>document.fonts.ready);
   await expect(page.locator('#campaign-view-title')).toBeInViewport();
   await page.screenshot({path:info.outputPath('f7g-'+name+'-'+width+'-'+locale+'.png'),animations:'disabled'});
  };
  const overflow=async()=>expect(await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(2);
  await overflow();
  await capture('hq','.pop-hq-hero');
  const nav=id=>page.getByTestId((mobile?'mobile-':'')+'nav-'+id);
  await page.locator('.pop-hq-destinations button').filter({has:page.locator('[data-art="intelligence-center"]')}).click();
  await expect(page.getByTestId('character-dossiers')).toBeFocused();
  await expect(nav('markets')).toHaveAttribute('aria-current','page');
  await page.getByTestId('focus-toggle-market-section-navigation').click();
  await expect(page.locator('.pop-terminal-section:visible')).toHaveCount(1);
  await page.getByTestId('jump-market-energy').click();
  await expect(page.locator('#market-energy')).toBeFocused();
  await expect(page.locator('#market-intelligence')).toBeHidden();
  await expect(page.locator('#market-intelligence')).toHaveAttribute('hidden','');
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('popoly:reveal-workspace',{detail:'character-dossiers'})));
  await expect(page.getByTestId('character-dossiers')).toBeVisible();
  await expect(page.locator('#market-energy')).toBeHidden();
  await page.getByTestId('focus-toggle-market-section-navigation').click();
  await expect(page.locator('.pop-terminal-section:visible')).toHaveCount(6);
  await overflow();
  await page.getByTestId('market-terminal').scrollIntoViewIfNeeded();
  await capture('markets','.pop-terminal-hero');
  await nav('corporation').click();
  await expect(page.getByTestId('empire-hero')).toBeVisible();
  await page.getByTestId('focus-toggle-empire-navigation').click();
  await expect(page.locator('.pop-empire-section:visible')).toHaveCount(1);
  await page.getByTestId('empire-link-nodeworks').click();
  await expect(page.locator('#empire-ownership')).toBeFocused();
  await expect(page.locator('#empire-structure')).toBeHidden();
  await page.getByTestId('focus-toggle-empire-navigation').click();
  await expect(page.locator('.pop-empire-section:visible')).toHaveCount(7);
  await overflow();
  await page.getByTestId('empire-hero').scrollIntoViewIfNeeded();
  await capture('corporation','.pop-empire-hero');
  await nav('events').click();
  await expect(page.getByTestId('world-desk')).toBeVisible();
  await overflow();
  await capture('world','.pop-world-hero');
  await nav('strategy').click();
  await expect(page.locator('.pop-polish-strategy')).toBeVisible();
  await overflow();
  await capture('strategy','.pop-polish-strategy');
  await page.getByTestId('review-turn').click();
  await expect(page.locator('.pop-polish-briefing')).toBeVisible();
  await expect(quarter).toHaveText('Q1 · 2035');
  await overflow();
  await capture('review','.pop-polish-briefing');
  await page.getByTestId('confirm-turn').click();
  for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
  await expect(quarter).toHaveText('Q2 · 2035');
  await nav('command').click();
  await expect(page.getByTestId('hq-revenue-history').locator('circle')).toHaveCount(1);
  expect(errors).toEqual([]);
 });
}
