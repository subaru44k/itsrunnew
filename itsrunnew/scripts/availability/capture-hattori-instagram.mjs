import { chromium } from 'playwright-core';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Manual review only. Never import a profile or persist cookies or signed image URLs.
const account = 'hattori.sports.ws';
const id = process.argv[2];
if (id && !/^[A-Za-z0-9_-]{8,20}$/.test(id)) throw Error('Expected Instagram post ID');
const profile = 'https://www.instagram.com/' + account + '/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ locale: 'ja-JP', viewport: { width: 1300, height: 900 } });
  const url = id ? profile + 'p/' + id + '/' : profile;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
  if (!id) {
    const links = page.locator('main a[href^="/hattori.sports.ws/p/"]');
    await links.first().waitFor({ timeout: 15000 });
    console.log(await links.evaluateAll((items) => items.map((link) => link.pathname)));
  } else {
    const time = page.locator('time[datetime]').first();
    await time.waitFor({ timeout: 15000 });
    const postedAt = await time.getAttribute('datetime');
    if (
      !postedAt ||
      !Number.isFinite(Date.parse(postedAt)) ||
      !new URL(page.url()).pathname.endsWith('/p/' + id + '/') ||
      !(await page.locator('a[href="/hattori.sports.ws/"]').count())
    )
      throw Error('Cannot verify post');
    await page.waitForTimeout(3000);
    const close = page.getByLabel('閉じる', { exact: true }).first();
    if (await close.isVisible()) {
      await close.click();
      await close.waitFor({ state: 'hidden', timeout: 5000 });
    }
    const dir = await mkdtemp(join(tmpdir(), 'itsrun-hattori-'));
    const hashes = [];
    const media = page.locator('img[alt^="Photo by 服部緑地スポーツ施設"]').first();
    const box = await media.boundingBox();
    if (!box || box.width < 450 || box.height < 450) throw Error('Unrecognized carousel');
    for (let slide = 1; slide <= 10; slide++) {
      await page.waitForTimeout(1500);
      const screenshot = await page.screenshot({ clip: box });
      const hash = 'sha256:' + createHash('sha256').update(screenshot).digest('hex');
      if (hashes.includes(hash)) throw Error('Repeated slide');
      hashes.push(hash);
      await writeFile(join(dir, slide + '.png'), screenshot);
      const buttons = page.locator('button');
      const next = await buttons.evaluateAll(
        (items, b) =>
          items.findIndex((item) => {
            const r = item.getBoundingClientRect();
            return (
              r.width > 0 &&
              r.x > b.x + b.width * 0.8 &&
              r.right <= b.x + b.width + 1 &&
              r.y > b.y &&
              r.bottom < b.y + b.height
            );
          }),
        box,
      );
      if (next < 0) break;
      if (slide === 10) throw Error('Too many slides');
      await buttons.nth(next).click();
    }
    if (await close.isVisible()) throw Error('Post obscured');
    console.log({ url, postedAt, dir, hashes });
  }
} finally {
  await browser.close();
}
