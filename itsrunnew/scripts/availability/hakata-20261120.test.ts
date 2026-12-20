import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
import { collectAdditionalAvailability } from './additional';
import { digest } from './ai-runtime';
import { aiFacilities } from './ai-sources';

vi.mock('./ai-source-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./ai-source-utils')>();
  return {
    ...actual,
    sourceInputs: (name: string, url: string, data: Buffer) => url.endsWith('.pdf')
      ? (url === decemberOnly ? [1] : [1, 2]).map(page => ({ name: `${name}-page-${page}.png`, url, kind: 'image', content: 'image', hash: digest('image') }))
      : actual.sourceInputs(name, url, data),
  };
});

const config = aiFacilities.find(facility => facility.key === 'hakata')!;
const guide = `${config.landing}guides/`;
const originalSchedule = `${config.landing}images/park/261120131059121.pdf`;
const revisedSchedule = `${config.landing}images/park/261122085032540.pdf`;
const latestSchedule = `${config.landing}images/park/261124164542522.pdf`;
const decemberOnly = `${config.landing}images/park/261201130732205.pdf`;
const januarySchedule = `${config.landing}images/park/261220150135560.pdf`;
const rules = `${config.landing}images/parknews/260512133125820.pdf`;
const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
const dates = [
  ...[11, 12].flatMap(month => Array.from({length: month === 11 ? 30 : 31}, (_, index) => `2026-${month}-${String(index + 1).padStart(2, '0')}`)),
  '2027-01-01',
];
const now = new Date('2026-11-25T00:00:00Z');

async function collect(selectedDates: string[], schedule: string, changeUrl?: string) {
  const version = schedule === januarySchedule ? '20261220' : schedule === decemberOnly ? '20261201' : schedule === latestSchedule ? '20261124' : schedule === revisedSchedule ? '20261122' : '20261120';
  const sources = new Map([
    [config.landing, gunzipSync(fixture(`hakata-${version}.html.gz`))],
    [guide, gunzipSync(fixture(`hakata-guide-${version}.html.gz`))],
    [schedule, fixture(`hakata-${version}.pdf`)],
    [rules, fixture('hakata-rules-20261102.pdf')],
  ]);
  const fetchImpl: typeof fetch = async input => {
    const url = String(input);
    const source = sources.get(url);
    if (!source) return new Response(null, {status: 404});
    const changed = url === guide
      ? Buffer.from(source.toString().replace('一般開放はいたしません', '一般開放します'))
      : Buffer.concat([source, Buffer.from('\n改版')]);
    const data = url === changeUrl ? changed : source;
    return new Response(new Uint8Array(data));
  };
  return (await collectAdditionalAvailability(selectedDates, { now, fetchImpl, apiKey: '' }))
    .filter(record => record.trackId === config.trackId);
}

it.each([
  {schedule: originalSchedule, november: ['X','9','13','9','9','15','?','?','9','9','9','9','?','?','?','9','9','9','9','9','?','?','9','9','9','9','9','14','X','9']},
  {schedule: revisedSchedule, november: ['X','9','13','9','9','15','9','15','9','9','9','9','X','14','15','9','9','9','9','9','X','9','9','9','9','9','9','14','X','9']},
  {schedule: latestSchedule, november: ['X','9','13','9','9','15','?','?','9','9','9','9','?','?','?','9','9','9','9','9','?','9','9','9','9','9','9','14','X','9']},
])('reads both exact winter pages of $schedule', async ({schedule, november}) => {
  const december = ['9','9','9','9','13','9','X','X','9','9','9','X','15','9','9','9','9','9','X','X','9','9','9','9','13','12','?','9','X','X','X'];
  if (schedule === latestSchedule) {
    december[7] = '14';
    december[19] = '9';
  }
  const expected = [...november, ...december, '-'];
  const records = await collect(dates, schedule);
  expect(records.map(record => record.date)).toEqual(dates);
  for (const [index, record] of records.entries()) {
    const mark = expected[index];
    const status = mark === 'X' ? 'unavailable' : mark === '9' ? 'available' : mark === '?' || mark === '-' ? 'unknown' : 'partially_available';
    expect(record.status, record.date).toBe(status);
    expect(record.unknownReason).toBe(mark === '?' ? 'insufficient_information' : mark === '-' ? 'outside_published_period' : null);
    if (status === 'available' || status === 'partially_available') {
      expect(record.source.url).toBe(schedule);
      expect(record.periods.map(period => [period.from, period.to])).toEqual([[`${mark.padStart(2, '0')}:00`, '17:00']]);
      expect(record.periods[0].conditions.join()).toContain('当日受付・支払い');
      if (status === 'partially_available') {
        const outage = schedule === latestSchedule && record.date === '2026-12-08';
        expect(record.periods[0].conditions.join()).toContain(outage ? '停電・断水' : '大会終了後');
      }
    } else {
      expect(record.periods).toEqual([]);
    }
  }
});

it.each([latestSchedule, guide, rules])('rejects a changed official input at %s', async url => {
  const [record] = await collect(['2026-12-05'], latestSchedule, url);
  expect(record).toMatchObject({status: 'unknown', unknownReason: 'source_changed', periods: []});
});


it('reads every day of the current December-only PDF without extending it into November or January', async () => {
  const records = await collect(['2026-11-30', ...dates.slice(30)], decemberOnly);
  expect(records.map(row => row.status === 'unavailable' ? 'X' : row.periods[0]?.from ?? '?')).toEqual(
    '? 09:00 09:00 09:00 09:00 13:00 09:00 X 14:00 09:00 09:00 09:00 X 15:00 09:00 09:00 09:00 09:00 09:00 X 09:00 09:00 09:00 09:00 09:00 13:00 12:00 ? 09:00 X X X ?'.split(' '),
  );
  expect(records[0].unknownReason).toBe('outside_published_period');
  expect(records[27].unknownReason).toBe('insufficient_information');
  expect(records.at(-1)?.unknownReason).toBe('outside_published_period');
  for (const row of records.filter(row => row.periods.length)) {
    expect(row.periods[0].to).toBe('17:00');
    expect(row.periods[0].conditions.join()).toContain('当日受付・支払い');
    expect(row.source.url).toBe(decemberOnly);
  }
});

it('rejects changes to the December-only original', async () => {
  const [record] = await collect(['2026-12-05'], decemberOnly, decemberOnly);
  expect(record).toMatchObject({ status: 'unknown', unknownReason: 'source_changed', periods: [] });
});

it('reads the December and January replacement with the correct auxiliary column and year', async () => {
  const january = Array.from({length: 31}, (_, i) => `2027-01-${String(i + 1).padStart(2, '0')}`);
  const [november, ...records] = await collect(['2026-11-30', ...dates.slice(30, -1), ...january, '2027-02-01'], januarySchedule);
  expect(november.unknownReason).toBe('outside_published_period');
  expect(records.at(-1)?.unknownReason).toBe('outside_published_period');
  const december = '9 9 9 9 13 9 X 14 9 9 9 X 15 9 9 9 9 9 X 9 9 9 9 9 13 12 ? 9 X X X';
  const januaryMarks = 'X X X 9 9 13 9 9 14 9 9 9 9 9 9 X 15 9 9 9 9 9 9 X 9 12 9 9 9 15 ?';
  for (const [index, mark] of `${december} ${januaryMarks}`.split(' ').entries()) {
    const record = records[index];
    const status = mark === 'X' ? 'unavailable' : mark === '?' ? 'unknown' : mark === '9' ? 'available' : 'partially_available';
    expect(record.status, record.date).toBe(status);
    expect(record.unknownReason).toBe(mark === '?' ? 'insufficient_information' : null);
    if (mark !== '?') expect(record.source.url).toBe(januarySchedule);
    if (status === 'available' || status === 'partially_available') {
      expect(record.periods).toMatchObject([{ from: `${mark.padStart(2, '0')}:00`, to: '17:00' }]);
      expect(record.periods[0].conditions.join()).toContain('当日受付・支払い');
      if (index >= 31 && status === 'partially_available') expect(record.periods[0].conditions.join()).toContain('大会終了後');
    }
  }
});

it('keeps the replacement January dates unknown when the official bytes change', async () => {
  const [record] = await collect(['2027-01-06'], januarySchedule, januarySchedule);
  expect(record).toMatchObject({ status: 'unknown', unknownReason: 'source_changed', periods: [] });
});
