// Extract local evidence for the scheduled reviewer. No OCR result authorizes publication.
import { createHash } from 'node:crypto';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';
const run = promisify(execFile);
const home = join(homedir(), '.local', 'share', 'itsrun');
const accounts = ['ParksAkirudai', 'ParksToneri', 'kurumea7', 'urayasu_rikujyo', 'hattori.sports.ws'];
export function hints(text) {
  const normalized = text.normalize('NFKC');
  return {
    dates: [...new Set(normalized.match(/(?:20\d\d年)?(?:1[0-2]|0?[1-9])月(?:[123]?\d日)?/g) ?? [])],
    times: [...new Set(normalized.match(/(?:[01]?\d|2[0-3])(?:時(?:[0-5]\d分)?|:[0-5]\d)/g) ?? [])],
    restrictions: [
      ...new Set(normalized.match(/休場|整備|貸切|中止|変更|不可|専用|制限|優先|禁止|中断|点検|補助|未定|臨時/g) ?? []),
    ],
  };
}
export function validateSnapshot(data, now) {
  const start = Date.parse(data.startedAt),
    end = Date.parse(data.finishedAt);
  if (!(start <= end && end <= now + 60000 && start >= now - 3600000) || !data.accounts.length)
    throw Error('Require a fresh capture');
  for (const entry of data.accounts) {
    if (!accounts.includes(entry.account)) throw Error('Invalid account');
    for (const post of entry.posts) {
      const base =
        entry.account === 'hattori.sports.ws'
          ? 'https://www.instagram.com/hattori.sports.ws/p/'
          : 'https://x.com/' + entry.account + '/status/';
      const suffix = post.url.slice(base.length);
      if (
        !post.url.startsWith(base) ||
        !(entry.account === 'hattori.sports.ws' ? /^[\w-]{8,20}\/$/ : /^\d{15,22}$/).test(suffix) ||
        !(Date.parse(post.postedAt ?? post.idTime) <= end + 60000)
      )
        throw Error('Invalid post');
    }
  }
}
export function missingToday(account, posts, now) {
  if (account !== 'kurumea7') return false;
  const jst = (ms) => new Date(ms + 9 * 3600000).toISOString();
  return (
    jst(now).slice(11, 16) >= '08:45' &&
    !posts.some((p) => jst(Date.parse(p.idTime)).slice(0, 10) === jst(now).slice(0, 10))
  );
}
export async function review(dir, recognize) {
  const data = JSON.parse(await readFile(join(dir, 'snapshot.json'), 'utf8'));
  validateSnapshot(data, Date.now());
  const errors = [],
    drafts = [];
  for (const { account, status, posts } of data.accounts) {
    if (status !== 'captured' || !posts.length) errors.push(account);
    if (missingToday(account, posts, Date.parse(data.finishedAt))) errors.push('kurumea7: check missing daily notice');
    for (const post of posts) {
      const pages = [];
      for (const { name, sha256 } of post.images) {
        if (!/^[\w-]+\.(png|jpg|webp)$/.test(name)) throw Error('Invalid capture filename');
        const path = join(dir, name);
        if (
          createHash('sha256')
            .update(await readFile(path))
            .digest('hex') !== sha256
        )
          throw Error('Image hash mismatch');
        try {
          const rows = await recognize(path);
          if (!Array.isArray(rows)) throw Error();
          pages.push({ name, sha256, rows, hints: hints(rows.map((r) => r.text).join('\n')) });
        } catch {
          errors.push(name);
        }
      }
      drafts.push({ account, url: post.url, postedAt: post.postedAt ?? post.idTime, hints: hints(post.text), pages });
    }
  }
  return { reviewRequired: true, startedAt: data.startedAt, errors, drafts };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = resolve(process.argv[2] || '');
  if (!['track-x', 'hattori'].some((key) => dir.startsWith(join(home, key, 'runs') + '/')))
    throw Error('Pass this run directory');
  const report = await review(dir, async (path) => {
    const { stdout } = await run(
      join(home, 'vision-env/bin/python'),
      [fileURLToPath(new URL('vision-ocr.py', import.meta.url)), path],
      { timeout: 90000, maxBuffer: 4000000 },
    );
    return JSON.parse(stdout);
  });
  const dest = join(dir, 'review.json');
  await writeFile(dest + '.tmp', JSON.stringify(report), { mode: 0o600 });
  await rename(dest + '.tmp', dest);
  console.log(dest, report.drafts.length, 'posts', report.errors.length, 'errors');
  if (report.errors.length) process.exitCode = 1;
}
