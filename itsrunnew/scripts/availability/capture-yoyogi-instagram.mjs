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

function visiblePostImage(previous) {
  for (const image of document.querySelectorAll('[role="dialog"] img')) {
    if (!image.complete || image.naturalWidth < 350 || image.naturalHeight < 250 || image.currentSrc === previous) continue;
    const rect = image.getBoundingClientRect();
    if (rect.width < 200 || rect.height < 160) continue;
    const centerX = rect.x + rect.width / 2;
    if (centerX < 0 || centerX >= innerWidth) continue;
    let parent = image.parentElement;
    while (parent) {
      if (['hidden', 'clip', 'auto', 'scroll'].includes(getComputedStyle(parent).overflowX)) {
        const bounds = parent.getBoundingClientRect();
        if (centerX < bounds.left || centerX >= bounds.right) break;
      }
      parent = parent.parentElement;
    }
    if (!parent) return {
      url: image.currentSrc,
      bounds: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
    };
  }
  return null;
}

async function capturePost(page, link, cutoff) {
  await page.locator(`main a[href="${link.path}"]`).first().click({ timeout: 10000 });
  const panel = page.getByRole('dialog');
  const date = panel.locator('time[datetime]').first();
  await date.waitFor({ state: 'attached', timeout: 12000 });
  const postedAt = await date.getAttribute('datetime');
  if (!postedAt || !Number.isFinite(Date.parse(postedAt))) throw new Error('Post timestamp unavailable');
  if (new URL(page.url()).pathname.match(postPath)?.[1] !== link.id) throw new Error('Unexpected Instagram post');
  if (!(await panel.locator(`a[href="${accountPath}"]`).count())) throw new Error('Post account unavailable');
  if (Date.parse(postedAt) < cutoff) {
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden', timeout: 10000 });
    return null;
  }
  const captionNode = panel.getByRole('heading', { level: 1 });
  const caption = await captionNode.count() ? (await captionNode.first().innerText()).trim() : '';
  const images = [];
  const seen = new Set();
  for (let slide = 0; slide < 20; slide += 1) {
    const image = await page.waitForFunction(visiblePostImage, [...seen].at(-1) ?? null, { timeout: 10000 });
    const { url, bounds } = await image.jsonValue();
    await image.dispose();
    if (!url || seen.has(url)) throw new Error('Instagram image or carousel slide unavailable');
    seen.add(url);
    images.push(await saveImage(url));
    const next = panel.getByRole('button', { name: /^(次へ|Next)$/ }).filter({ visible: true });
    const carouselButton = await next.evaluateAll((buttons, imageBounds) => buttons.findIndex(button => {
      const rect = button.getBoundingClientRect();
      const x = rect.x + rect.width / 2;
      const y = rect.y + rect.height / 2;
      return x > imageBounds.left && x < imageBounds.right && y > imageBounds.top && y < imageBounds.bottom;
    }), bounds);
    if (carouselButton < 0) break;
    if (slide === 19) throw new Error('Instagram carousel is longer than the capture limit');
    await next.nth(carouselButton).click();
    if (new URL(page.url()).pathname.match(postPath)?.[1] !== link.id) throw new Error('Instagram navigated to another post');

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
    const cutoff = Date.now() - 75 * 86400000;
    for (const link of [...recent.values()].slice(0, limit)) {
      try {
        const post = await capturePost(page, link, cutoff);
        if (post) posts.push(post);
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
