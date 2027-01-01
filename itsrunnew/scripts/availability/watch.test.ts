import { describe, it, expect } from 'vitest';
import { inspectPage, inspect, difference, coverage, readCandidate, targets } from './source-watch';
import { hints, validateSnapshot, missingToday } from './social-review.mjs';
import sources from './official-sources.json';
const url = 'https://example.org/index';
describe('source patrol', () => {
  it('detects text, replacement links, ignores scripts, secrets and unrelated sites', () => {
    const page = (month: string, text = '予定表', script = '') =>
      inspectPage(
        `<main><a href="${month}.pdf">${text}</a><a href="/x.pdf?signature=secret">陸上</a><a href="https://bad.invalid/a.pdf">個人</a><script>${script}</script></main>`,
        url,
      );
    const before = { a: page('12') };
    expect(difference({ a: page('12', '予定表', 'new') }, before)).toEqual([]);
    expect(difference({ a: page('12', '変更') }, before)).toHaveLength(1);
    expect(difference({ a: page('01') }, before)).toMatchObject([
      { added: ['https://example.org/01.pdf'], removed: ['https://example.org/12.pdf'] },
    ]);
    expect(() => inspectPage('<title>メンテナンスモード</title>', url)).toThrow();
  });
  it('isolates replaced images and rejects disguised documents', async () => {
    await expect(inspect(sources.kashiwa.url, async () => new Response('<html>no</html>'))).rejects.toThrow();
    const image = await inspect(sources.kumagayaDec.url, async () => new Response(new Uint8Array([255, 216, 255, 1])));
    expect(image.changed).toBe(true);
  });
  it('accepts an indexed HTML schedule while rejecting a binary replacement', async () => {
    const url = sources.mitsuzawaJan.url;
    const result = await inspect(url, async () => new Response('<main>2027年1月 陸上競技場 トラック個人利用</main>'));
    expect(result.entry.kind).toBe('page');
    await expect(inspect(url, async () => new Response('%PDF-'))).rejects.toThrow('Unexpected document type');
  });
  it('distinguishes upcoming deadlines from failures', () => {
    const data = coverage([
      {
        date: '2026-12-29',
        timezone: 'Asia/Tokyo',
        schemaVersion: 1,
        generatedAt: '2026-12-29T01:00Z',
        facilities: [],
      },
    ]);
    expect(data.review.find((r) => r.trackId === sources.hattori.trackId)).toEqual({
      trackId: sources.hattori.trackId,
      lastReviewedCell: '2027-01-08',
    });
    expect(data.faults).toEqual([]);
  });
  it('keeps hints separate from availability and rejects old or foreign snapshots', () => {
    expect(hints('１２月３日 ９：３０ 貸切')).toEqual({ dates: ['12月3日'], times: ['9:30'], restrictions: ['貸切'] });
    const now = Date.now(),
      time = new Date(now).toISOString();
    const data = {
      startedAt: time,
      finishedAt: time,
      accounts: [
        { account: 'kurumea7', posts: [{ url: 'https://x.com/kurumea7/status/2134068695919988831', idTime: time }] },
      ],
    };
    expect(missingToday('kurumea7', [], Date.parse('2026-12-18T22:00Z'))).toBe(false);
    expect(missingToday('kurumea7', [], Date.parse('2026-12-19T01:30Z'))).toBe(true);
    expect(missingToday('kurumea7', [{ idTime: '2026-12-18T23:30Z' }], Date.parse('2026-12-19T01:30Z'))).toBe(false);
    validateSnapshot(data, now);
    expect(() => validateSnapshot(data, now + 3600001)).toThrow();
    data.accounts[0].posts[0].url = 'https://example.org';
    expect(() => validateSnapshot(data, now)).toThrow();
  });
});

it('requires a current same-origin PDF link and validates its bytes', async () => {
  const index = targets[0],
    url = new URL('/t.pdf', index).href;
  const entry = inspectPage('<a href="/t.pdf">利用表</a>', index);
  const mock = async () => new Response('unavailable');
  await expect(readCandidate(index, 'https://bad.invalid/t.pdf', entry, mock)).rejects.toThrow('Unlisted');
  await expect(readCandidate(index, url, entry, mock)).rejects.toThrow('Expected PDF');
});

it('keeps the Gion index and current PDFs under surveillance after December was withdrawn', () => {
  expect(targets).toEqual(expect.arrayContaining([sources.gionFeb.landing, sources.gionJan.url, sources.gionFeb.url]));
  expect(targets).not.toContain(sources.gionDec.url);
});
