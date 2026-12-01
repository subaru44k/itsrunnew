import { createHash } from 'node:crypto';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const profileUrl = 'https://www.instagram.com/odanokanrinin/';
const accountPath = '/odanokanrinin/';
const postPath = /^\/(?:odanokanrinin\/)?p\/([A-Za-z0-9_-]+)\/$/;
const localDirectory = resolve(process.env.ITSRUN_ODA_INSTAGRAM_DIR ?? join(homedir(), '.local', 'share', 'itsrun', 'oda-instagram'));
const setup = process.argv[2] === '--login';
const limit = Number(process.env.ITSRUN_ODA_INSTAGRAM_LIMIT ?? '24');

const digest = value => createHash('sha256').update(value).digest('hex');

async function saveImage(url) {
  const { hostname, protocol } = new URL(url);
  if (protocol !== 'https:' || !/\.(cdninstagram\.com|fbcdn\.net)$/.test(hostname)) {
    throw new Error('Unsupported Instagram image host');
  }
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) })
    .catch(() => { throw new Error('Instagram image request failed'); });
  const mediaType = response.headers.get('content-type')?.split(';')[0];
  const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mediaType];
  if (!response.ok || !extension) throw new Error('Instagram did not return a supported image');
  const maxBytes = 12 * 1024 * 1024;
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > maxBytes) throw new Error('Instagram image exceeds the capture size limit');
    chunks.push(chunk);
  }
  if (!length) throw new Error('Instagram returned an empty image');
  const bytes = Buffer.concat(chunks);
  const sha256 = digest(bytes);
  const file = `images/${sha256}.${extension}`;
  await writeFile(join(localDirectory, file), bytes, { mode: 0o600 });
  return { file, imageHash: `sha256:${sha256}` };
}

async function capturePost(page, link) {
  await page.locator(`main a[href="${link.path}"]`).first().click({ timeout: 10000 });
  const panel = page.getByRole('dialog');
  const date = panel.locator('time[datetime]').first();
  await date.waitFor({ state: 'attached', timeout: 12000 });
  const postedAt = await date.getAttribute('datetime');
  if (!postedAt || !Number.isFinite(Date.parse(postedAt))) throw new Error('Post timestamp unavailable');
  if (new URL(page.url()).pathname.match(postPath)?.[1] !== link.id) throw new Error('Unexpected Instagram post');
  if (!(await panel.locator(`a[href="${accountPath}"]`).count())) throw new Error('Post account unavailable');
  const captionNode = panel.getByRole('heading', { level: 1 });
  const caption = await captionNode.count() ? (await captionNode.first().innerText()).trim() : '';
  const images = [];
  const seen = new Set();
  for (let slide = 0; slide < 20; slide += 1) {
    const url = await panel.locator('img').evaluateAll(elements => {
      const documentWindow = elements[0]?.ownerDocument.defaultView;
      if (!documentWindow) return null;
      return elements
        .filter(image => image.complete && image.naturalWidth >= 350 && image.naturalHeight >= 250)
        .filter(image => {
          const rect = image.getBoundingClientRect();
          const center = image.ownerDocument.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          return rect.width >= 200 && rect.height >= 160 && center === image;
        })
        .sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0]?.currentSrc ?? null;
    });
    if (!url || seen.has(url)) throw new Error('Instagram image or carousel slide unavailable');
    seen.add(url);
    images.push(await saveImage(url));
    const next = panel.getByRole('button', { name: /^(次へ|Next)$/ }).filter({ visible: true });
    if (!await next.count()) break;
    if (slide === 19) throw new Error('Instagram carousel is longer than the capture limit');
    await next.first().click();
    await page.waitForFunction(previous => Array.from(document.querySelectorAll('[role="dialog"] img'))
      .some(image => {
        const rect = image.getBoundingClientRect();
        const visible = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === image;
        return visible && image.complete && image.naturalWidth >= 350 && image.currentSrc !== previous;
      }), url, { timeout: 6500 });
  }
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden', timeout: 10000 });
  return {
    url: `https://www.instagram.com/p/${link.id}/`, postedAt, caption,
    captionHash: caption ? `sha256:${digest(caption)}` : null,
    images,
  };
}

async function main() {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 24) throw new Error('Capture limit must be between 1 and 24');
  await mkdir(join(localDirectory, 'images'), { recursive: true, mode: 0o700 });
  const browser = await chromium.launchPersistentContext(join(localDirectory, 'chrome-profile'), {
    channel: 'chrome', headless: !setup, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', viewport: { width: 1440, height: 1000 },
  }).catch(() => { throw new Error('Dedicated Chrome profile could not start. Close its other window and retry.'); });
  try {
    const page = browser.pages()[0] ?? await browser.newPage();
    if (setup) {
      await page.goto('https://www.instagram.com/accounts/login/');
      console.log('Sign in in the dedicated Chrome window and close the window to finish.');
      if (!page.isClosed()) await new Promise(done => page.once('close', done));
      return;
    }
    await page.goto(profileUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
    const grid = page.locator('main a').filter({ has: page.locator('img') });
    await page.locator('main a[href*="/p/"]').first().waitFor({ timeout: 15000 })
      .catch(() => { throw new Error('Instagram post grid unavailable. Check sign-in in the dedicated profile.'); });
    const links = await grid.evaluateAll(elements => elements.map(element => element.getAttribute('href')));
    const recent = new Map();
    for (const path of links) {
      const id = path?.match(postPath)?.[1];
      if (id) recent.set(id, { path, id });
    }
    if (!recent.size) throw new Error('No Instagram posts found');
    const posts = [];
    for (const link of [...recent.values()].slice(0, limit)) {
      try {
        posts.push(await capturePost(page, link));
      } catch (error) {
        if (error?.name === 'TimeoutError') throw new Error(`Timed out reading post ${link.id}`);
        if (error?.message?.startsWith('Instagram') || error?.message?.startsWith('Post')) {
          throw new Error(`Post ${link.id}: ${error.message}`);
        }
        throw new Error(`Could not capture post ${link.id}`);
      }
    }
    const manifest = join(localDirectory, 'snapshot.json');
    const pending = `${manifest}.${process.pid}.tmp`;
    await writeFile(pending, JSON.stringify({ account: 'odanokanrinin', fetchedAt: new Date().toISOString(), posts }, null, 2) + '\n', { mode: 0o600 });
    await rename(pending, manifest);
    console.log(`Captured ${posts.length} Instagram posts in the local snapshot.`);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
