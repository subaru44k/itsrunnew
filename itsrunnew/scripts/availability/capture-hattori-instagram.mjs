import { chromium } from 'playwright-core';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, writeFile, rename } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

// Review candidates only. Never import a profile or persist cookies or signed image URLs.
const account = 'hattori.sports.ws';
const batch = process.argv[2] === '--recent';
const id = batch ? undefined : process.argv[2];
if (id && !/^[A-Za-z0-9_-]{8,20}$/.test(id)) throw Error('Expected Instagram post ID');
const profile = 'https://www.instagram.com/' + account + '/';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const root = join(homedir(), '.local', 'share', 'itsrun', 'hattori', 'runs');
await mkdir(root, { recursive: true, mode: 0o700 });
const dir = await mkdtemp(join(root, Date.now() + '-'));
const page = await browser.newPage({ locale: 'ja-JP', viewport: { width: 1300, height: 900 } });
async function capture(id) {
  const url = id ? profile + 'p/' + id + '/' : profile;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
  if (!id) {
    const links = page.locator('main a[href^="/hattori.sports.ws/p/"]');
    await links.first().waitFor({ timeout: 15000 });
    return [...new Set(await links.evaluateAll((items) => items.map((link) => link.pathname)))];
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
    if (Date.parse(postedAt) > Date.now() + 60000) throw Error('Future post');
    if (batch && Date.parse(postedAt) < Date.now() - 30 * 86400000) return;
    await page.waitForTimeout(3000);
    const close = page.getByLabel('閉じる', { exact: true }).first();
    if (await close.isVisible()) {
      await close.click();
      await close.waitFor({ state: 'hidden', timeout: 5000 });
    }
    const images = [];
    const description = await page
      .locator('meta[property="og:description"]')
      .first()
      .getAttribute('content', { timeout: 5000 });
    if (!description?.includes(account)) throw Error('Unverified post description');
    // The only exact span match can be the username. Keep the verified post description.
    const text = description;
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
      const name = id + '-' + slide + '.png';
      await writeFile(join(dir, name), screenshot, { mode: 0o600 });
      images.push({ name, sha256: hash.slice(7) });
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
    return { url, postedAt, text, images };
  }
}
try {
  const snapshot = { startedAt: new Date().toISOString(), accounts: [] };
  const paths = id ? [new URL(profile).pathname + 'p/' + id + '/'] : await capture();
  if (!batch && !id) console.log(paths);
  else {
    const ids = paths
      .map((path) => path.match(/^\/hattori\.sports\.ws\/p\/([A-Za-z0-9_-]{8,20})\/$/)?.[1])
      .filter(Boolean);
    const posts = [],
      incomplete = [];
    for (const code of ids.slice(0, 12)) {
      try {
        const post = await capture(code);
        if (post) posts.push(post);
      } catch {
        incomplete.push(code);
      }
    }
    const status = !posts.length ? 'failed' : incomplete.length ? 'partial' : 'captured';
    snapshot.accounts.push({ account, status, incomplete, posts });
    snapshot.finishedAt = new Date().toISOString();
    await writeFile(join(dir, 'snapshot.tmp'), JSON.stringify(snapshot), { mode: 0o600 });
    await rename(join(dir, 'snapshot.tmp'), join(dir, 'snapshot.json'));
    console.log('Run directory:', dir);
    console.log(
      account,
      status,
      posts.length,
      'posts',
      posts.reduce((n, p) => n + p.images.length, 0),
      'images',
      incomplete.length,
      'incomplete',
    );
    if (status !== 'captured') process.exitCode = 1;
  }
} finally {
  await browser.close();
}
