import {test,expect} from '@playwright/test';
test('F8A Russian resolved news renders translated headlines and preserves facts on locale switch',async({page})=>{
 test.setTimeout(90_000);
 await page.setViewportSize({width:1440,height:1000});
 await page.addInitScript(()=>localStorage.setItem('popoly-tech-dominion-locale','ru'));
 await page.goto('/');
 await page.getByTestId('start-campaign').click();
 await expect(page.getByTestId('current-quarter')).toHaveText('Q1 · 2035');
 await page.getByTestId('review-turn').click();
 await page.getByTestId('confirm-turn').click();
 for(let m=1;m<=3;m++)await page.getByTestId('advance-month').click();
 await page.getByTestId('nav-events').click();
 const feed=page.getByTestId('world-news');
 await expect(feed).toBeVisible();
 const articles=feed.getByTestId('world-news-entry');
 await expect(articles.first()).toBeVisible();
 const ru=await articles.locator('h3').allTextContents();
 expect(ru.length).toBeGreaterThan(0);
 for(const headline of ru)expect(headline).toMatch(/[А-Яа-яЁё]/);
 await page.getByRole('button',{name:'Сменить язык'}).click();
 await expect(page.locator('.pop-experience')).toHaveAttribute('lang','en');
 const en=await articles.locator('h3').allTextContents();
 expect(en.length).toBe(ru.length);
 for(let i=0;i<en.length;i++){expect(en[i]).not.toBe(ru[i]);expect(en[i]).not.toMatch(/[А-Яа-яЁё]/);}
 await page.getByRole('button',{name:'Change language'}).click();
 await expect(page.locator('.pop-experience')).toHaveAttribute('lang','ru');
 await expect.poll(()=>articles.locator('h3').allTextContents()).toEqual(ru);
 await expect(page.getByTestId('current-quarter')).toHaveText('Q2 · 2035');
});
