import { test, expect } from '@playwright/test';

async function captureLatePanel(page,info,panel,name){
  await expect(panel).toBeVisible();
  for(const img of await panel.locator('img').all()){
    await img.scrollIntoViewIfNeeded();
    await expect.poll(()=>img.evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
  }
  await page.evaluate(()=>document.fonts.ready);
  await panel.screenshot({path:info.outputPath('f7g-late-'+name+'.png'),animations:'disabled',style:'.pop-turn-bar{position:static!important}.pop-mobile-nav{visibility:hidden!important}'});
}
async function start(page, locale = 'en') {
  await page.addInitScript((lang) => localStorage.setItem('popoly-tech-dominion-locale', lang), locale);
  await page.goto('/');
  await page.getByTestId('start-campaign').click();
  await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
}

test('desktop: plan, cross-view decisions, explicit confirmation, renewal navigation and archive', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await start(page);
  await page.getByTestId('nav-strategy').click();
  await page.getByTestId('initiative-negotiate-firm-power').click();
  await page.getByTestId('nav-events').click();
  await expect(page.getByText('No time-limited world decisions')).toBeVisible();
  await page.getByTestId('review-turn').click();
  await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
  await expect(page.locator('.pop-plan-order')).toHaveCount(1);
  await expect(page.locator('.pop-plan-order')).toContainText('Negotiate additional firm power');
  await page.getByTestId('confirm-turn').click();
  await expect(page.getByTestId('pulse-month')).toHaveAttribute('data-month', '1');
  await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
  await expect(page.getByTestId('nav-corporation')).toBeDisabled();
  await page.getByTestId('advance-month').click();
  await expect(page.getByTestId('pulse-month')).toHaveAttribute('data-month', '2');
  await page.getByTestId('campaign-save').click();
  await expect(page.getByRole('status')).toContainText('Campaign snapshot saved locally.');
  await page.getByTestId('campaign-archive').click();
  await page.getByRole('button', { name: 'Reload', exact: true }).click();
  await expect(page.getByTestId('pulse-month')).toHaveAttribute('data-month', '2');
  await page.getByTestId('advance-month').click();
  await expect(page.getByTestId('pulse-month')).toHaveAttribute('data-month', '3');
  await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
  await page.getByTestId('advance-month').click();
  await expect(page.getByTestId('current-quarter')).toHaveText('Q2 · 2035');
  await expect(page.getByText('The world has moved', { exact: true })).toBeVisible();
  await expect(page.locator('.pop-report')).toContainText('Q1 · 2035');
  await page.getByTestId('nav-command').click();
  await page.getByRole('button', { name: 'Review renewal terms' }).first().click();
  await expect(page.locator('#contract-asterion-contract-a')).toBeVisible();
  await expect(page.getByTestId('nav-corporation')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#contract-asterion-contract-a')).toBeFocused();
  await page.locator('#contract-asterion-contract-a').getByRole('checkbox').check();
  await page.getByTestId('review-turn').click();
  await expect(page.locator('.pop-plan-order')).toContainText('asterion-contract-a');
  await page.locator('.pop-plan-order').click();
  await expect(page.locator('#contract-asterion-contract-a').getByRole('checkbox')).toBeChecked();
  await page.getByTestId('campaign-save').click();
  await expect(page.getByRole('status')).toContainText('Campaign snapshot saved locally.');
  await page.getByTestId('campaign-archive').click();
  await expect(page.locator('.pop-storage')).toBeVisible();
  await page.getByRole('button', { name: 'Reload', exact: true }).click();
  await expect(page.getByTestId('current-quarter')).toHaveText('Q2 · 2035');
  await expect(page.getByTestId('nav-command')).toHaveAttribute('aria-current', 'page');
});

test('mobile: Russian navigation, turn review, no accidental advance and usable controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page, 'ru');
  await expect(page.locator('.pop-app')).toHaveAttribute('lang', 'ru');
  for (const view of ['command', 'corporation', 'markets', 'events', 'strategy', 'review']) {
    await page.getByTestId('mobile-nav-' + view).click();
    await expect(page.getByTestId('mobile-nav-' + view)).toHaveAttribute('aria-current', 'page');
    await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
    await expect(page.getByTestId('review-turn')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, 'horizontal overflow in ' + view).toBeLessThanOrEqual(2);
  }
  await expect(page.getByTestId('confirm-turn')).toHaveText('Утвердить план и начать квартал');
  await page.getByTestId('confirm-turn').click();
  await expect(page.getByTestId('pulse-month')).toHaveAttribute('data-month', '1');
  await page.getByTestId('advance-month').click();
  await expect(page.getByTestId('pulse-month')).toHaveAttribute('data-month', '2');
  await page.getByTestId('emergency-study').click();
  await expect(page.getByText('Экстренное распоряжение зафиксировано', { exact: false })).toBeVisible();
  await page.getByTestId('advance-month').click();
  await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
  await page.getByTestId('advance-month').click();
  await expect(page.getByTestId('current-quarter')).toHaveText('Q2 · 2035');
  await expect(page.locator('.pop-report')).toBeVisible();
  await page.getByRole('button', { name: 'Вернуться к управлению' }).click();
  await expect(page.getByTestId('mobile-nav-command')).toHaveAttribute('aria-current', 'page');
});


test('monthly world dilemma: selected response survives reload and appears in chronicle', async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await start(page);
  let observed = false;
  for (let quarter = 1; quarter <= 8; quarter++) {
    await page.getByTestId('review-turn').click();
    await page.getByTestId('confirm-turn').click();
    await page.getByTestId('advance-month').click();
    await expect(page.getByTestId('pulse-month')).toHaveAttribute('data-month', '2');
    const event = page.getByTestId('monthly-dilemma');
    if (await event.count()) {
      const title = await event.locator('h3').innerText();
      const scene=event.getByTestId('negotiation-scene');
      await scene.scrollIntoViewIfNeeded();
      await expect.poll(()=>scene.locator('img').evaluate(i=>i.complete&&i.naturalWidth>0)).toBe(true);
      await scene.screenshot({path:info.outputPath('f7c-dilemma.png'),animations:'disabled'});
      const selected = event.getByRole('button', { name: 'Choose response', exact: true }).first();
      await selected.click();
      await expect(event.getByText('Response locked', { exact: true })).toBeVisible();
      await page.getByTestId('campaign-save').click();
      await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
      await page.getByTestId('campaign-archive').click();
      await page.getByRole('button', { name: 'Reload', exact: true }).click();
      await expect(page.getByTestId('pulse-month')).toHaveAttribute('data-month', '2');
      await expect(page.getByTestId('monthly-dilemma').getByText('Response locked', { exact: true })).toBeVisible();
      await page.getByTestId('advance-month').click();
      await page.getByTestId('advance-month').click();
      await page.getByTestId('nav-events').click();
      await expect(page.locator('#event-chronicle')).toContainText(title);
      await page.getByTestId('chronicle-filter-dilemma').click();
      await expect(page.locator('#event-chronicle')).toContainText(title);
      await page.getByTestId('chronicle-filter-supply').click();
      await expect(page.locator('#event-chronicle')).not.toContainText(title);
      await page.getByTestId('chronicle-filter-all').click();
      await expect(page.locator('#event-chronicle')).toContainText(title);
      observed = true;
      break;
    }
    await page.getByTestId('advance-month').click();
    await page.getByTestId('advance-month').click();
    await expect(page.getByText('The world has moved', { exact: true })).toBeVisible();
  }
  expect(observed, 'At least one authored dilemma in the guided opening for seed 2035').toBe(true);
});


test('character dossiers: observed memory and estimates survive campaign reload', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await start(page);
  await page.getByTestId('nav-markets').click();
  const roster = page.getByTestId('character-dossiers');
  await expect(roster.locator('.pop-character-roster button')).toHaveCount(8);
  await page.getByTestId('character-daniel-crow').click();
  await expect(page.getByTestId('character-detail')).toContainText('No recorded interactions yet.');
  await page.getByTestId('review-turn').click();
  await page.getByTestId('confirm-turn').click();
  for (let i = 0; i < 3; i++) await page.getByTestId('advance-month').click();
  await expect(page.getByTestId('current-quarter')).toHaveText('Q2 · 2035');
  await page.getByTestId('nav-markets').click();
  await page.getByTestId('character-daniel-crow').click();
  await expect(page.getByTestId('character-detail')).toContainText('Contracted service delivered');
  await expect(page.getByTestId('character-detail')).toContainText('May favor continued commercial cooperation');
  await page.getByTestId('campaign-save').click();
  await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
  await page.getByTestId('campaign-archive').click();
  await page.getByRole('button', { name: 'Reload', exact: true }).click();
  await page.getByTestId('nav-markets').click();
  await page.getByTestId('character-daniel-crow').click();
  await expect(page.getByTestId('character-detail')).toContainText('Contracted service delivered');
  await expect(page.getByTestId('character-detail')).not.toContainText('relationshipScore');
});


test('campaign identity: choose ambition, record a resolved quarter and export persistent history', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem('popoly-tech-dominion-locale', 'en'));
  await page.goto('/');
  await page.getByTestId('ambition-resilience').click();
  await expect(page.getByTestId('ambition-resilience')).toHaveAttribute('aria-pressed','true');
  await page.getByTestId('start-campaign').click();
  await expect(page.getByTestId('campaign-identity')).toContainText('Guardian of stability');
  await page.getByTestId('review-turn').click();
  await page.getByTestId('confirm-turn').click();
  for(let i=0;i<3;i++) await page.getByTestId('advance-month').click();
  await page.getByTestId('nav-events').click();
  await expect(page.getByTestId('chronicle-quarter-1')).toBeVisible();
  const pendingDownload=page.waitForEvent('download');
  await page.getByTestId('export-chronicle').click();
  expect((await pendingDownload).suggestedFilename()).toBe('popoly-chronicle.json');
  await page.getByTestId('campaign-save').click();
  await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
  await page.getByTestId('campaign-archive').click();
  await page.getByRole('button',{name:'Reload',exact:true}).click();
  await page.getByTestId('nav-events').click();
  await expect(page.getByTestId('campaign-identity')).toContainText('Guardian of stability');
  await expect(page.getByTestId('chronicle-quarter-1')).toBeVisible();
});


test('corporate ownership: preview and confirm share acquisition, persist register', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await start(page);
  await page.getByTestId('nav-corporation').click();
  const ownership=page.getByTestId('corporate-ownership');
  await expect(ownership).toContainText('72.00%');
  await page.getByTestId('corporate-action-buy-founders').click();
  await expect(page.getByTestId('corporate-preview')).toContainText('500,000');
  await expect(ownership).toContainText('72.00%');
  await page.getByTestId('confirm-corporate-action').click();
  await expect(ownership).toContainText('77.00%');
  await expect(page.getByTestId('corporate-record-1')).toBeVisible();
  await expect(page.getByTestId('corporate-action-buy-fund')).toHaveCount(0);
  await page.getByTestId('campaign-save').click();
  await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
  await page.getByTestId('campaign-archive').click();
  await page.getByRole('button',{name:'Reload',exact:true}).click();
  await page.getByTestId('nav-corporation').click();
  await expect(page.getByTestId('corporate-ownership')).toContainText('77.00%');
  await expect(page.getByTestId('corporate-record-1')).toBeVisible();
});


test('activist investor: autonomous entry and premium share acquisition', async ({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await start(page);
  for(let quarter=1;quarter<=3;quarter++){
    await page.getByTestId('review-turn').click();
    await page.getByTestId('confirm-turn').click();
    for(let month=1;month<=3;month++)await page.getByTestId('advance-month').click();
  }
  await expect(page.getByTestId('current-quarter')).toHaveText('Q4 · 2035');
  await page.getByTestId('nav-corporation').click();
  await expect(page.getByTestId('activist-pressure')).toContainText('Halden purchased shares');
  await expect(page.getByTestId('activist-pressure')).toContainText('5.00%');
  await page.getByTestId('corporate-action-buy-halden').click();
  await expect(page.getByTestId('corporate-preview')).toContainText('Halden Capital');
  await page.getByTestId('confirm-corporate-action').click();
  await expect(page.getByTestId('activist-pressure')).toContainText('0.00%');
  await expect(page.getByTestId('corporate-record-4')).toContainText('Acquire Halden shares at premium');
});


test('executive management: board, competing offer and binding option grant', async ({page},info)=>{
  await page.setViewportSize({width:1440,height:900});
  await start(page);
  for(let q=1;q<=4;q++){
    await page.getByTestId('review-turn').click();
    await page.getByTestId('confirm-turn').click();
    for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
  }
  await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2036');
  await page.getByTestId('nav-corporation').click();
  await expect(page.getByTestId('executive-management')).toContainText('Board of directors');
  const chamber=page.getByTestId('board-chamber');
  await expect(chamber.getByTestId('board-seat')).toHaveCount(5);
  await expect(chamber.locator('.pop-board-vote-track')).toHaveCount(2);
  for(const track of await chamber.locator('.pop-board-vote-track').all())await expect(track.locator('i')).toHaveCount(5);
  const chamberArt=chamber.locator('.pop-board-room img');
  await chamberArt.scrollIntoViewIfNeeded();
  await expect.poll(()=>chamberArt.evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
  await chamber.screenshot({path:info.outputPath('f7e-board-chamber.png'),animations:'disabled'});
  await expect(page.getByTestId('cto-status')).toContainText('Competing employment offer');
  await page.getByTestId('executive-action-retain-options').click();
  await expect(page.getByTestId('executive-preview')).toContainText('50,000 existing Meridian shares');
  await page.getByTestId('confirm-executive-action').click();
  await expect(page.getByTestId('cto-status')).toContainText('50,000');
  await expect(page.getByTestId('executive-action-retain-cash')).toHaveCount(0);
  await page.getByTestId('campaign-save').click();
  await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
  await page.getByTestId('campaign-archive').click();
  await page.getByRole('button',{name:'Reload',exact:true}).click();
  await page.getByTestId('nav-corporation').click();
  await expect(page.getByTestId('cto-status')).toContainText('Option vesting');
});


test('acquisitions: independent operating target, controlling block and reload',async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await start(page);
  for(let q=1;q<=5;q++){
    await page.getByTestId('review-turn').click();
    await page.getByTestId('confirm-turn').click();
    for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
  }
  await expect(page.getByTestId('current-quarter')).toHaveText('Q2 · 2036');
  await page.getByTestId('nav-corporation').click();
  await expect(page.getByTestId('acquisition-market')).toContainText('Vela Edge Systems');
  await expect(page.getByTestId('vela-voting-share')).toHaveText('0.00%');
  await expect(page.getByTestId('empire-link-vela-edge')).toHaveAttribute('data-controlled','false');
  await page.getByTestId('acquisition-action-friendly-control').click();
  await expect(page.getByTestId('acquisition-preview')).toContainText('600,000');
  await page.getByTestId('confirm-acquisition').click();
  await expect(page.getByTestId('vela-voting-share')).toHaveText('60.00%');
  await expect(page.getByTestId('empire-link-vela-edge')).toHaveAttribute('data-controlled','true');
  await expect(page.getByTestId('acquisition-record-6')).toBeVisible();
  await page.getByTestId('campaign-save').click();
  await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
  await page.getByTestId('campaign-archive').click();
  await page.getByRole('button',{name:'Reload',exact:true}).click();
  await page.getByTestId('nav-corporation').click();
  await expect(page.getByTestId('vela-voting-share')).toHaveText('60.00%');
});


test('corporate group: control acquisition, subsidiary funding and persistence',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await start(page);
 for(let q=1;q<=5;q++){
   await page.getByTestId('review-turn').click();
   await page.getByTestId('confirm-turn').click();
   for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 }
 await page.getByTestId('nav-corporation').click();
 await page.getByTestId('acquisition-action-friendly-control').click();
 await page.getByTestId('confirm-acquisition').click();
 await page.getByTestId('review-turn').click();
 await page.getByTestId('confirm-turn').click();
 for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 await page.getByTestId('nav-corporation').click();
 await expect(page.getByTestId('group-controlled-count')).toHaveText('2');
 await page.getByTestId('select-company-vela-edge').click();
 await page.getByTestId('group-action-capital-support').click();
 await expect(page.getByTestId('group-preview')).toBeVisible();
 await page.getByTestId('confirm-group-action').click();
 await expect(page.getByTestId('group-record-7')).toBeVisible();
 await page.getByTestId('campaign-save').click();
 await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
 await page.getByTestId('campaign-archive').click();
 await page.getByRole('button',{name:'Reload',exact:true}).click();
 await page.getByTestId('nav-corporation').click();
 await expect(page.getByTestId('group-controlled-count')).toHaveText('2');
 await expect(page.getByTestId('group-record-7')).toBeVisible();
});


test('competitive tender: rejected offer, binding counter and controlling settlement',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await start(page);
 for(let q=1;q<=7;q++){
   await page.getByTestId('review-turn').click();
   await page.getByTestId('confirm-turn').click();
   for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 }
 await page.getByTestId('nav-corporation').click();
 await expect(page.getByTestId('competitive-tender')).toContainText('Competing offer for control');
 await page.getByTestId('tender-base-bid').click();
 await page.getByTestId('confirm-tender').click();
 await expect(page.getByTestId('competitive-tender')).toContainText('Seller counteroffer');
 await page.getByTestId('review-turn').click();
 await page.getByTestId('confirm-turn').click();
 for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 await page.getByTestId('nav-corporation').click();
 await page.getByTestId('tender-accept-counter').click();
 await page.getByTestId('confirm-tender').click();
 await expect(page.getByTestId('competitive-tender')).toContainText('Meridian won the tender');
 await expect(page.getByTestId('vela-voting-share')).toHaveText('60.00%');
});


test('banking market: distinct lender policies and save persistence',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await start(page);
 for(let q=1;q<=2;q++){
   await page.getByTestId('review-turn').click();
   await page.getByTestId('confirm-turn').click();
   for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 }
 await page.getByTestId('nav-corporation').click();
 await expect(page.getByTestId('banking-market')).toBeVisible();
 await expect(page.getByTestId('bank-policy-northstar-commercial-bank')).toContainText('Northstar Commercial Bank');
 await expect(page.getByTestId('bank-policy-frontier-development-bank')).toContainText('Frontier Development Bank');
 await expect(page.getByTestId('bank-policy-northstar-commercial-bank')).toContainText('Base quarterly lending rate');
 await page.getByTestId('campaign-save').click();
 await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
 await page.getByTestId('campaign-archive').click();
 await page.getByRole('button',{name:'Reload',exact:true}).click();
 await page.getByTestId('nav-corporation').click();
 await expect(page.getByTestId('banking-market')).toBeVisible();
});


test('capital market: funded secondary trade and saved investment portfolio',async({page},info)=>{
 await page.setViewportSize({width:1440,height:900});
 await start(page);
 for(let q=1;q<=9;q++){
   await page.getByTestId('review-turn').click();
   await page.getByTestId('confirm-turn').click();
   for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 }
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('capital-market')).toContainText('Atlas Infrastructure Fund');
 const chart=page.getByTestId('capital-market').getByTestId('market-history-chart');
 await expect(chart.locator('circle')).toHaveCount(1);
 await expect(chart).toContainText('One observed quarter; no trend yet.');
 await chart.screenshot({path:info.outputPath('f7d-capital-history.png'),animations:'disabled'});
 await expect(page.getByTestId('market-shares-meridian-group')).toHaveText('0');
 await page.getByTestId('market-action-buy').click();
 await expect(page.getByTestId('market-preview')).toContainText('100,000');
 await page.getByTestId('jump-market-capital').click();
 await page.getByTestId('focus-toggle-market-section-navigation').click();
 await page.getByTestId('jump-market-energy').click();
 await expect(page.getByTestId('market-preview')).toBeHidden();
 await page.getByTestId('jump-market-capital').click();
 await expect(page.getByTestId('market-preview')).toContainText('100,000');
 await expect(page.getByTestId('market-shares-meridian-group')).toHaveText('0');
 await captureLatePanel(page,info,page.getByTestId('market-preview'),'equity-preview');
 await page.getByTestId('focus-toggle-market-section-navigation').click();
 await page.getByTestId('confirm-market-trade').click();
 await expect(page.getByTestId('market-shares-meridian-group')).toHaveText('100,000');
 await expect(page.getByTestId('market-record-10-player')).toBeVisible();
 await page.getByTestId('campaign-save').click();
 await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
 await page.getByTestId('campaign-archive').click();
 await page.getByRole('button',{name:'Reload',exact:true}).click();
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('market-shares-meridian-group')).toHaveText('100,000');
});


test('energy market: fixed-price agreement and save reload',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await start(page);
 await page.getByTestId('review-turn').click();
 await page.getByTestId('confirm-turn').click();
 for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('energy-market')).toBeVisible();
 await page.getByTestId('energy-fix-price').click();
 await expect(page.getByTestId('energy-preview')).toContainText('8 MW');
 await page.getByTestId('confirm-energy').click();
 await expect(page.getByTestId('fixed-power-contract')).toContainText('Active supply agreement');
 await page.getByTestId('campaign-save').click();
 await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
 await page.getByTestId('campaign-archive').click();
 await page.getByRole('button',{name:'Reload',exact:true}).click();
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('fixed-power-contract')).toContainText('Active supply agreement');
});


test('technology research: funded external adoption and persistent efficiency',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await start(page);
 for(let q=1;q<=3;q++){
   await page.getByTestId('review-turn').click();
   await page.getByTestId('confirm-turn').click();
   for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 }
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('technology-research')).toBeVisible();
 await expect(page.getByTestId('technology-nodeworks-reduction')).toHaveText('0.0%');
 await page.getByTestId('research-action-license-external').click();
 await expect(page.getByTestId('research-preview')).toBeVisible();
 await page.getByTestId('confirm-research').click();
 await expect(page.getByTestId('technology-nodeworks-reduction')).toHaveText('8.0%');
 await page.getByTestId('campaign-save').click();
 await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
 await page.getByTestId('campaign-archive').click();
 await page.getByRole('button',{name:'Reload',exact:true}).click();
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('technology-nodeworks-reduction')).toHaveText('8.0%');
 await expect(page.getByTestId('external-technology-installed')).toBeVisible();
});


test('resource economy: shared factory funding and commissioned supplier capacity',async({page},info)=>{
 await page.setViewportSize({width:1440,height:900});
 await start(page);
 for(let q=1;q<=4;q++){
   await page.getByTestId('review-turn').click();
   await page.getByTestId('confirm-turn').click();
   for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 }
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('resource-economy')).toBeVisible();
 await expect(page.getByTestId('resource-factory-pool')).toHaveText('10 MW-eq');
 await page.getByTestId('review-factory-investment').click();
 await expect(page.getByTestId('factory-investment-preview')).toBeVisible();
 await page.getByTestId('confirm-factory-investment').click();
 await expect(page.getByTestId('factory-investment-status')).toHaveText('Factory expansion under construction');
 for(let q=5;q<=6;q++){
   await page.getByTestId('review-turn').click();
   await page.getByTestId('confirm-turn').click();
   for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 }
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('resource-factory-pool')).toHaveText('12 MW-eq');
 await expect(page.getByTestId('factory-investment-status')).toHaveText('Factory expansion completed');
 const chart=page.getByTestId('resource-economy').getByTestId('market-history-chart');
 await expect(chart.locator('circle')).toHaveCount(3);
 await expect(chart).toContainText('Recorded quarterly quotes');
 await chart.screenshot({path:info.outputPath('f7d-resource-history.png'),animations:'disabled'});
 await page.getByTestId('campaign-save').click();
 await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
 await page.getByTestId('campaign-archive').click();
 await page.getByRole('button',{name:'Reload',exact:true}).click();
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('resource-factory-pool')).toHaveText('12 MW-eq');
});


test('economic integration: shock and sealed two-megawatt Kestrel auction',async({page})=>{
 await page.setViewportSize({width:1440,height:900});
 await start(page);
 for(let q=1;q<=11;q++){
   await page.getByTestId('review-turn').click();
   await page.getByTestId('confirm-turn').click();
   for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 }
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('economic-integration')).toContainText('Energy shock active');
 await expect(page.getByTestId('kestrel-power-auction')).toContainText('2 MW');
 await expect(page.getByTestId('kestrel-power-auction')).not.toContainText('Rival bid');
 await page.getByTestId('kestrel-bid-pass').click();
 await expect(page.getByTestId('kestrel-auction-preview')).toBeVisible();
 await page.getByTestId('confirm-kestrel-bid').click();
 await expect(page.getByTestId('kestrel-power-auction')).toContainText('Kestrel won power rights');
 await page.getByTestId('campaign-save').click();
 await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
 await page.getByTestId('campaign-archive').click();
 await page.getByRole('button',{name:'Reload',exact:true}).click();
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('kestrel-power-auction')).toContainText('Kestrel won power rights');
});


test('living world: autonomous rival evidence and persistence',async({page})=>{
 test.setTimeout(120_000);
 await page.setViewportSize({width:1440,height:900});
 await start(page);
 for(let q=1;q<=14;q++){
   await page.getByTestId('review-turn').click();
   await page.getByTestId('confirm-turn').click();
   for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 }
 await page.getByTestId('nav-markets').click();
 const panel=page.getByTestId('rival-economy-signals');
 await expect(panel).toContainText('Kestrel Compute');
 await expect(panel).toContainText('Financial reserves and internal strategy remain confidential');
 await expect(panel).not.toContainText(/\$[\d,]+/);
 const before=await panel.textContent();
 expect(before).not.toBeNull();
 await page.getByTestId('campaign-save').click();
 await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
 await page.getByTestId('campaign-archive').click();
 await page.getByRole('button',{name:'Reload',exact:true}).click();
 await page.getByTestId('nav-markets').click();
 await expect.poll(()=>page.getByTestId('rival-economy-signals').textContent()).toBe(before);
});


test('living world: Regional Herald feed and public reputation survive reload',async({page})=>{
 test.setTimeout(120_000);
 await page.setViewportSize({width:1440,height:900});
 await start(page);
 for(let q=1;q<=15;q++){
   await page.getByTestId('review-turn').click();
   await page.getByTestId('confirm-turn').click();
   for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 }
 await page.getByTestId('nav-markets').click();
 const panel=page.getByTestId('regional-herald');
 await expect(panel).toContainText('Regional Herald');
 await expect(page.getByTestId('press-reputation')).toBeVisible();
 const before=await panel.textContent();
 expect(before).not.toBeNull();
 await page.getByTestId('campaign-save').click();
 await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
 await page.getByTestId('campaign-archive').click();
 await page.getByRole('button',{name:'Reload',exact:true}).click();
 await page.getByTestId('nav-markets').click();
 await expect.poll(()=>page.getByTestId('regional-herald').textContent()).toBe(before);
});


test('living world: Pale Circuit preparation, response and persistence',async({page},info)=>{
 test.setTimeout(120_000);
 await page.setViewportSize({width:1440,height:900});
 await start(page);
 for(let q=1;q<=16;q++){
   await page.getByTestId('review-turn').click();
   await page.getByTestId('confirm-turn').click();
   for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 }
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('cyber-protection')).toHaveText('Not prepared');
 await page.getByTestId('cyber-action-prepare').click();
 await page.getByTestId('confirm-cyber').click();
 await expect(page.getByTestId('cyber-protection')).toHaveText('Prepared');
 await page.getByTestId('review-turn').click();
 await page.getByTestId('confirm-turn').click();
 for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('pale-circuit-incident')).toContainText('Incident active');
 await captureLatePanel(page,info,page.getByTestId('pale-circuit-incident'),'cyber-incident');
 await page.getByTestId('cyber-action-isolate').click();
 await page.getByTestId('confirm-cyber').click();
 await expect(page.getByTestId('pale-circuit-incident')).toContainText('Isolate affected infrastructure');
 await page.getByTestId('campaign-save').click();
 await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
 await page.getByTestId('campaign-archive').click();
 await page.getByRole('button',{name:'Reload',exact:true}).click();
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('pale-circuit-incident')).toContainText('Isolate affected infrastructure');
});


test('living world: strategic alliance terms and history survive reload',async({page})=>{
 test.setTimeout(120_000);
 await page.setViewportSize({width:1440,height:900});
 await start(page);
 for(let q=1;q<=18;q++){
   await page.getByTestId('review-turn').click();
   await page.getByTestId('confirm-turn').click();
   for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 }
 await page.getByTestId('nav-markets').click();
 const panel=page.getByTestId('strategic-alliance');
 await expect(panel).toContainText('Asterion AI');
 await expect(panel).toContainText('Performance deposit');
 await expect(panel).toContainText('Minimum delivered flexible workload');
 const before=await panel.textContent();
 expect(before).not.toBeNull();
 await page.getByTestId('campaign-save').click();
 await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
 await page.getByTestId('campaign-archive').click();
 await page.getByRole('button',{name:'Reload',exact:true}).click();
 await page.getByTestId('nav-markets').click();
 await expect.poll(()=>page.getByTestId('strategic-alliance').textContent()).toBe(before);
});


test('living world: market intelligence workspace and evidence archive survive reload',async({page},info)=>{
 test.setTimeout(120_000);
 await page.setViewportSize({width:1440,height:900});
 await start(page);
 for(let q=1;q<=19;q++){
   await page.getByTestId('review-turn').click();
   await page.getByTestId('confirm-turn').click();
   for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 }
 await page.getByTestId('nav-markets').click();
 const panel=page.getByTestId('market-intelligence');
 await expect(panel).toContainText('Kestrel Compute');
 await expect(panel).toContainText('Commission market intelligence');
 const before=await panel.textContent();
 expect(before).not.toBeNull();
 await page.getByTestId('campaign-save').click();
 await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
 await page.getByTestId('campaign-archive').click();
 await page.getByRole('button',{name:'Reload',exact:true}).click();
 await page.getByTestId('nav-markets').click();
 await expect.poll(()=>page.getByTestId('market-intelligence').textContent()).toBe(before);
 await page.getByTestId('nav-command').click();
 await page.getByTestId('review-turn').click();
 await page.getByTestId('confirm-turn').click();
 for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 await page.getByTestId('nav-markets').click();
 const world=page.getByTestId('living-world-integration');
 await expect(world).toContainText('Commercial consequences');
 const worldBefore=await world.textContent();
 await page.getByTestId('campaign-save').click();
 await expect(page.locator('.pop-storage-message')).toContainText('Campaign snapshot saved locally.');
 await page.getByTestId('campaign-archive').click();
 await page.getByRole('button',{name:'Reload',exact:true}).click();
 await page.getByTestId('nav-markets').click();
 await expect.poll(()=>page.getByTestId('living-world-integration').textContent()).toBe(worldBefore);
 await page.getByTestId('nav-command').click();
 await page.getByTestId('review-turn').click();
 await page.getByTestId('confirm-turn').click();
 for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('regulatory-influence')).toContainText('Regional infrastructure review');
 await page.getByTestId('nav-command').click();
 await page.getByTestId('review-turn').click();
 await page.getByTestId('confirm-turn').click();
 for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('state-procurement')).toContainText('Regional Digital Services Agency');
 await expect(page.getByTestId('state-procurement')).toContainText('Public appropriation');
 await captureLatePanel(page,info,page.getByTestId('state-procurement'),'public-procurement');
 await page.getByTestId('nav-command').click();
 await page.getByTestId('review-turn').click();
 await page.getByTestId('confirm-turn').click();
 for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 await page.getByTestId('nav-markets').click();
 const aurelia=page.getByTestId('sovereign-capital');
 await expect(aurelia).toContainText('Aurelia Sovereign Investment Fund');
 await expect(aurelia).toContainText('Holding voting share');
 await captureLatePanel(page,info,aurelia,'sovereign-capital');
 await page.getByTestId('character-aurelia-director').click();
 await expect(page.getByTestId('character-detail')).toContainText('Selene Ardent');
 await expect(page.getByTestId('character-detail').locator('[data-art="selene-ardent"]')).toHaveAttribute('data-art-status','available');
 await captureLatePanel(page,info,page.getByTestId('character-detail'),'selene');
 await page.getByTestId('nav-command').click();
 await page.getByTestId('review-turn').click();
 await page.getByTestId('confirm-turn').click();
 for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 await page.getByTestId('nav-markets').click();
 const policy=page.getByTestId('political-influence');
 await expect(policy).toContainText('Regional grid policy consultation');
 await expect(policy).toContainText('Protected regional reserve');
 await policy.getByTestId('policy-action-abstain').click();
 await policy.getByRole('button',{name:'Confirm policy submission'}).click();
 await expect(policy).toContainText('Awaiting policy resolution');
 await captureLatePanel(page,info,policy,'policy-submission');

 await page.getByTestId('nav-command').click();
 await page.getByTestId('review-turn').click();
 await page.getByTestId('confirm-turn').click();
 for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 await page.getByTestId('nav-markets').click();
 await expect(page.getByTestId('political-influence')).toContainText('Regional grid policy consultation');
 await expect(page.getByTestId('political-influence')).toContainText('Protected regional reserve');
 const strategicIntel=page.getByTestId('strategic-intelligence');
 await expect(strategicIntel).toContainText('Intelligence and counterintelligence');
 await expect(strategicIntel).toContainText('Commercial confidentiality risk');
 await expect(strategicIntel).toContainText('Confidentiality protection');
 const powerPosition=page.getByTestId('power-position');
 await expect(powerPosition).toContainText('Institutional position');
 await expect(powerPosition).toContainText('Remaining public appropriation');
 await expect(powerPosition).toContainText('Forecasts matched / checked');
 await captureLatePanel(page,info,strategicIntel,'strategic-intelligence');
 await captureLatePanel(page,info,powerPosition,'institutional-position');
 await page.getByTestId('nav-events').click();
 await expect(page.getByTestId('world-news').getByTestId('world-news-entry').first()).toBeVisible();
 await captureLatePanel(page,info,page.getByTestId('world-news').getByTestId('world-news-entry').first(),'published-news');





});
