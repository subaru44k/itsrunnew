// Run against the local production build with vite preview --port 4189.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
try {
  const page = await browser.newPage({ viewport: {width: 360, height: 780}, isMobile: true, hasTouch: true });
  const origin = 'http://localhost:4189';
  const calls = [];
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin === origin) return route.continue();
    if (url.pathname !== '/photo') return route.abort();
    calls.push(req.postDataJSON());
    return route.fulfill({ json: {status: calls.length === 1 ? 'received' : 'duplicate'} });
  });
  await page.goto(origin + '/tracks/yoyogi-park-athletic-track');
  await page.click('.dm-action');
  assert.equal(await page.getAttribute('.profile-link','href'), 'https://x.com/itsrun_page');
  await page.click('.close-action');
  const data = await page.evaluate(() => document.createElement('canvas').toDataURL('image/jpeg').split(',')[1]);
  for (const date of ['', '2026-12-01']) {
    await page.click('.photo-action:not(.dm-action)');
    await page.locator('.photo-dialog input[type=file]').last().setInputFiles({name:'schedule.jpg',mimeType:'image/jpeg',buffer:Buffer.from(data,'base64')});
    const input = page.locator('.date-field input');
    assert.equal(await input.inputValue(),'');
    if (date) await input.fill(date);
    assert(await page.locator('.photo-dialog').evaluate(el => el.scrollWidth <= el.clientWidth));
    await page.click('form .submit-action');
    await page.waitForSelector('.photo-dialog .success');
    assert.equal(calls.at(-1).date,date);
    assert.deepEqual(Object.keys(calls.at(-1)).sort(),['bytes','date','dateSource']);
    assert.equal((await page.innerText('.success')).includes('すでに'),!!date);
    await page.click('.close-action');
  }
  assert.equal(calls.length,2);
  console.log('PASS Oda photo, optional date, DM, duplicate (360px, mocked API)');
} finally { await browser.close(); }
