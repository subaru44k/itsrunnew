import { xImages } from './x-image.mjs';
import { chromium } from 'playwright-core';
import { createHash } from 'node:crypto';
import { mkdir, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
const root = join(homedir(), '.local', 'share', 'itsrun', 'track-x');
const accounts = ['ParksAkirudai', 'ParksToneri', 'kurumea7', 'urayasu_rikujyo'];
const digest = (data) => createHash('sha256').update(data).digest('hex');
const selected = process.argv.slice(2);
if (selected.some((account) => !accounts.includes(account))) throw Error('Unknown official account');
const start = Date.now();
const out = join(root, 'runs', String(start));
await mkdir(out, { recursive: true, mode: 0o700 });
console.log('Run directory:', out);
const context = await chromium.launchPersistentContext(join(root, 'chrome-profile'), {
  channel: 'chrome',
  headless: false,
  locale: 'ja-JP',
  timezoneId: 'Asia/Tokyo',
  viewport: { width: 1280, height: 1000 },
});
async function capture(page, account) {
  const response = await page.goto('https://x.com/' + account, { waitUntil: 'domcontentloaded', timeout: 30000 });
  if (!response?.ok()) throw Error('profile unavailable');
  const articles = page
    .locator('[role=article],article')
    .filter({ has: page.locator('a[href^="/' + account + '/status/"]') });
  await articles.first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(1600);
  const posts = new Map();
  const failures = [];
  for (let pass = 0; pass < 3; pass++) {
    const items = await articles.evaluateAll(
      (nodes, account) =>
        nodes.flatMap((node) => {
          const prefix = '/' + account + '/status/';
          const urls = [...node.querySelectorAll('a[href]')].filter(
            (a) => a.origin === 'https://x.com' && a.pathname.startsWith(prefix),
          );
          const link = urls.find((a) => /^\d+$/.test(a.pathname.slice(prefix.length)));
          if (!link || node.innerText.match(/@[a-zA-Z0-9_]+/)?.[0].toLowerCase() !== '@' + account.toLowerCase())
            return [];
          const id = link.pathname.slice(prefix.length);
          const images = [...node.querySelectorAll('img')]
            .map((img) => img.currentSrc || img.src)
            .filter((src) => src.startsWith('https://pbs.twimg.com/media/'));
          const n = new Set(urls.filter((a) => a.pathname.startsWith(link.pathname + '/photo/')).map((a) => a.pathname))
            .size;
          return [{ id, text: node.innerText, images, n, pinned: /^(固定|Pinned)/.test(node.innerText) }];
        }),
      account,
    );

    for (const { id, text, images, n, pinned } of items) {
      if (posts.has(id)) continue;
      const stamp = Number(BigInt(id) >> 22n) + 1288834974657;
      if (!pinned && stamp < start - 45 * 86400000) continue;
      if (stamp > start + 60000 || stamp < 0) continue;
      // Snowflake time is a cross-check. Review the displayed date and original notice separately.
      if (
        !/陸上|競技場|開放|個人利|個人使|貸切|休場|休館|レーン|空き状況|点検|中止|利用不可|変更|閉鎖|規制/.test(text) &&
        !pinned
      )
        continue;
      const post = {
        url: 'https://x.com/' + account + '/status/' + id,
        idTime: new Date(stamp).toISOString(),
        pinned,
        text,
        images: [],
      };
      for (const [idx, url] of xImages(images).entries()) {
        try {
          const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(12000) });
          const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[
            res.headers.get('content-type')?.split(';')[0]
          ];
          if (!res.ok || !ext) throw Error();
          const bytes = Buffer.from(await res.arrayBuffer());
          if (!bytes.length || bytes.length > 12000000) throw Error();
          const name = account + '-' + id + '-' + (idx + 1) + '.' + ext;
          await writeFile(join(out, name), bytes, { mode: 0o600 });
          post.images.push({ name, sha256: digest(bytes) });
        } catch {
          failures.push(id);
        }
      }
      if (n > post.images.length) failures.push(id);
      posts.set(id, post);
    }
    if (!items.length || posts.size >= 20 || pass === 2) break;
    await page.evaluate(() => window.scrollBy(0, window.innerHeight * 2));
    await page.waitForTimeout(1500);
  }
  const list = [...posts.values()].sort((a, b) => b.idTime.localeCompare(a.idTime));
  return {
    account,
    status: !list.length ? 'no_matching_posts' : failures.length ? 'partial' : 'captured',
    incomplete: [...new Set(failures)],
    posts: list,
  };
}
const snapshot = { startedAt: new Date(start).toISOString(), publicSampleOnly: true, accounts: [] };
try {
  const page = context.pages()[0] ?? (await context.newPage());
  for (const account of selected.length ? new Set(selected) : accounts) {
    const data = await capture(page, account).catch(() => ({ account, status: 'failed', posts: [] }));
    snapshot.accounts.push(data);
    console.log(
      account,
      data.status,
      data.posts.length,
      data.posts.reduce((n, p) => n + p.images.length, 0),
      data.posts[0]?.idTime,
    );
    if (data.status !== 'captured') process.exitCode = 1;
  }
} finally {
  await context.close();
}
snapshot.finishedAt = new Date().toISOString();
await writeFile(join(out, 'snapshot.tmp'), JSON.stringify(snapshot, null, 2), { mode: 0o600 });
await rename(join(out, 'snapshot.tmp'), join(out, 'snapshot.json'));
