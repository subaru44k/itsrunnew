import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { reviewedX, applyX } from './reviewed-x';
import sources from './reviewed-x-posts.json';
import { dateKeys } from './range';
const now = new Date('2026-12-19T06:30:00Z');
const dates = dateKeys('2026-12-19', 31);
const guide: typeof fetch = async (url) => {
  if (String(url) === 'https://shisetsu.mizuno.jp/m-7411/guide') {
    return new Response(gunzipSync(readFileSync(new URL('./fixtures/x-kurume-20261222.html.gz', import.meta.url))).toString());
  }
  const key = Object.entries(sources).find(([, v]) => (Array.isArray(v) ? v[0].guide : v.guide) === String(url))?.[0];
  return new Response(
    gunzipSync(readFileSync(new URL('./fixtures/x-' + key + '-20261219.html.gz', import.meta.url))).toString(),
  );
};
it('uses explicit dates, hours and restrictions only', async () => {
  const records = await reviewedX(dates, now, guide);
  const row = (key: keyof typeof sources, date: string) => {
    const source = sources[key];
    return records.get(date + (Array.isArray(source) ? source[0] : source).trackId);
  };
  expect(records.size).toBe(17);
  expect(row('akirudai', '2026-12-23')?.periods[0]).toMatchObject({ from: '09:00', to: '17:00' });
  expect(row('akirudai', '2026-12-20')?.status).toBe('unavailable');
  expect(row('akirudai', '2027-01-03')?.status).toBe('unknown');
  expect(row('akirudai', '2027-01-09')).toBeUndefined();
  expect(row('toneri', '2026-12-22')?.periods.map((p) => p.from)).toEqual(['13:00', '18:00']);
  expect(row('toneri', '2026-12-25')?.periods.map((p) => p.from)).toEqual(['09:00', '18:00']);
  expect(row('toneri', '2026-12-27')).toBeUndefined();
  expect(row('urayasu', '2026-12-19')?.status).toBe('unavailable');
  const k = row('kurume', '2026-12-19')!;
  expect(k.periods).toMatchObject([{ from: '13:00', to: '17:00' }]);
  expect(applyX({ ...k, status: 'unavailable' }, k).status).toBe('unavailable');
  expect(applyX({ ...k, status: 'unknown', unknownReason: 'fetch_failed' }, k).status).toBe('unknown');
  expect(applyX({ ...k, trackId: 'yoyogi-park-athletic-track' }, k).trackId).toBe('yoyogi-park-athletic-track');
});
it('rejects premature, expired and unverified evidence', async () => {
  expect((await reviewedX(dates, new Date('2026-12-19T06:00Z'), guide)).size).toBe(0);
  expect((await reviewedX(dates, new Date('2027-02-01'), guide)).size).toBe(0);
  for (const request of [
    async () => new Response('<html>changed</html>'),
    async () => {
      throw Error();
    },
  ]) {
    const records = await reviewedX(dates, now, request);
    expect([...records.values()].every((r) => r.status === 'unknown' && !r.periods.length)).toBe(true);
  }
});

it('keeps the December 20 main stadium schedule attached to its own post and date', async () => {
  const day = '2026-12-20';
  const target = sources.kurume[1];
  const dates = ['2026-12-19', day, '2026-12-21'];
  const before = await reviewedX(dates, new Date('2026-12-20T01:29:50Z'), guide);
  expect(before.has(day + target.trackId)).toBe(false);

  const records = await reviewedX(dates, new Date('2026-12-20T01:30:00Z'), guide);
  expect(records.get(day + target.trackId)).toMatchObject({
    status: 'partially_available',
    source: { url: target.url, publishedAt: target.postedAt },
    periods: [{
      from: '09:00', to: '17:00', status: 'available', scope: 'full_track',
      conditions: ['当日8:30時点の陸上競技場。変更は電話で確認。補助競技場は別表'],
    }],
  });
  expect(records.has('2026-12-19' + target.trackId)).toBe(false);
  expect(records.has('2026-12-21' + target.trackId)).toBe(false);
});

it('uses the December 22 Urayasu confirmation only for that date and preserves official closures', async () => {
  const post = sources.urayasu[1];
  const dates = ['2026-12-19', '2026-12-21', post.date, '2026-12-23'];
  expect((await reviewedX(dates, new Date('2026-12-21T22:04:09Z'), guide)).has(post.date + post.trackId)).toBe(false);

  const records = await reviewedX(dates, new Date(post.capturedAt), guide);
  const update = records.get(post.date + post.trackId)!;
  expect(update).toMatchObject({
    status: 'available',
    source: { url: post.url, publishedAt: post.postedAt },
    periods: [{ from: '09:00', to: '17:00', conditions: ['陸上競技のみ。投てき不可。スパイクは全天候型の9mm以下'] }],
  });
  expect(dates.filter((date) => records.has(date + post.trackId))).toEqual([post.date]);
  const closed = { ...update, status: 'unavailable' as const };
  expect(applyX(closed, update)).toBe(closed);
});

it('publishes the official Kurume main track closure only on the confirmed date', async () => {
  const post = sources.kurume[2];
  const days = dateKeys('2026-12-22', 8);
  const records = await reviewedX(days, new Date(post.capturedAt), guide);
  expect(days.filter(date => records.has(date + post.trackId))).toEqual([post.date]);
  expect(records.get(post.date + post.trackId)).toMatchObject({
    status: 'unavailable',
    source: { url: post.url, publishedAt: post.postedAt },
    periods: [{ from: null, to: null, status: 'unavailable' }],
  });
  const changed = await reviewedX([post.date], new Date(post.capturedAt), async () =>
    new Response('<a href="https://x.com/kurumea7">公式X</a>'));
  expect(changed.get(post.date + post.trackId)).toMatchObject({ status: 'unknown', periods: [] });
});

it.each(sources.kurume.slice(3, 6))('checks Kurume $date main track and excludes auxiliary hours', async (post) => {
  const html = readFileSync(new URL('./fixtures/x-kurume-20261223.html', import.meta.url), 'utf8');
  const next = new Date(Date.parse(post.date) + 86400000).toISOString().slice(0, 10);
  const read = (body: string) => reviewedX([post.date, next], new Date(post.capturedAt), async () => new Response(body));
  const rows = await read(html);
  expect(rows.get(post.date + post.trackId)).toMatchObject({
    status: 'partially_available',
    source: { url: post.url, publishedAt: post.postedAt },
    periods: [{ from: '09:00', to: '17:00', scope: 'full_track' }],
  });
  expect(rows.has(next + post.trackId)).toBe(false);
  const changed = await read(html.replace('9:00～17:00', '9:00～15:00'));
  expect(changed.get(post.date + post.trackId)).toMatchObject({ status: 'unknown', periods: [] });
});

it('limits the Urayasu shot put exception to the afternoon of December 24', async () => {
  const post = sources.urayasu[2];
  const records = await reviewedX(['2026-12-24', '2026-12-25'], new Date(post.capturedAt), guide);
  const update = records.get('2026-12-24' + post.trackId)!;
  expect(update).toMatchObject({
    status: 'available',
    source: { url: post.url, publishedAt: post.postedAt },
    periods: [{ from: '13:00', to: '17:00', conditions: ['陸上競技のみ。砲丸投を除く投てき不可。スパイクは全天候型の9mm以下'] }],
  });
  expect(records.has('2026-12-25' + post.trackId)).toBe(false);
  const closure = { ...update, status: 'unavailable' as const };
  expect(applyX(closure, update)).toBe(closure);
});

it('keeps the December 25 Urayasu evening session separate from the afternoon', async () => {
  const post = sources.urayasu[3];
  const records = await reviewedX([post.date, '2026-12-26'], new Date(post.capturedAt), guide);
  const conditions = ['陸上競技のみ。砲丸投を除く投てき不可。スパイクは全天候型の9mm以下'];
  expect(records.get(post.date + post.trackId)).toMatchObject({
    status: 'available',
    source: { url: post.url, publishedAt: post.postedAt },
    periods: [
      { from: '13:00', to: '17:00', conditions },
      { from: '19:00', to: '21:00', conditions },
    ],
  });
  expect(records.has('2026-12-26' + post.trackId)).toBe(false);
});

it('keeps Toneri weekly sources separate and leaves the year-end closure intact', async () => {
  const [prior, next] = sources.toneri;
  const rows = await reviewedX(dateKeys('2026-12-26', 10), new Date(next.capturedAt), guide);
  const get = (date: string) => rows.get(date + next.trackId);
  expect(get('2026-12-26')?.source.url).toBe(prior.url);
  for (const day of ['2026-12-27', '2026-12-28']) {
    expect(get(day)).toMatchObject({
      source: { url: next.url },
      status: 'partially_available',
      periods: [{ from: '18:00', to: '21:00', conditions: ['track_only', '場内撮影禁止。急な開放中止あり'] }],
    });
  }
  for (const day of dateKeys('2026-12-29', 7)) expect(get(day)).toBeUndefined();
});

it('uses the confirmed Toneri evening recheck on Dec 28', async () => {
  const source = sources.toneri[1];
  const rows = await reviewedX(['2026-12-28'], new Date('2026-12-27T23:08:00Z'), guide);
  expect(rows.get('2026-12-28' + source.trackId)).toMatchObject({
    freshness: { fetchedAt: source.recheck?.checkedAt },
    periods: [{ from: '18:00', to: '21:00' }],
  });
});
