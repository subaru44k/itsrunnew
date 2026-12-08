import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { parseNissanTrack } from './collectors';

const html = gunzipSync(readFileSync(new URL('./fixtures/nissan-20261208.html.gz', import.meta.url))).toString();
const now = new Date('2026-12-08T00:00:00Z');
const stadium = 'nissan-stadium-track';
const field = 'nissan-field-kozukue';
const evening = ['17:00', '21:00'];
const morning = ['09:00', '12:00'];
const afternoon = ['13:00', '16:00'];

it.each([
  [stadium, {
    '2026-12-04': [evening], '2026-12-07': [evening], '2026-12-14': [evening], '2026-12-28': [evening],
    '2027-01-04': [evening], '2027-01-08': [evening], '2027-01-11': [afternoon], '2027-01-18': [evening],
    '2027-01-22': [evening], '2027-01-25': [evening], '2027-01-31': [afternoon],
  }],
  [field, {
    '2026-12-12': [morning, afternoon], '2026-12-19': [afternoon], '2026-12-26': [morning, afternoon],
  }],
] as const)('matches the reviewed December and January sessions for %s', (trackId, expected: Record<string, readonly string[][]>) => {
  for (const month of ['2026-12', '2027-01']) {
    for (let day = 1; day <= 31; day++) {
      const date = month + '-' + String(day).padStart(2, '0');
      const record = parseNissanTrack(html, { date, now }, trackId);
      const periods = expected[date];
      expect(record.periods.map(period => [period.from, period.to]), date).toEqual(periods ?? []);
      if (periods) {
        expect(record.status).toBe('partially_available');
        expect(record.evidence.parserVersion).toBe('nissan-reviewed-20261208');
        expect(record.warnings.join()).toContain('事前申し込み不要・当日受付');
        expect(record.warnings.join()).toContain('終了1時間前');
        expect(record.warnings.join()).toContain(trackId === stadium ? '6〜9レーン' : '6〜8レーン');
      } else {
        expect(record).toMatchObject({ status: 'unknown', unknownReason: 'insufficient_information' });
      }
    }
  }
});

it.each([stadium, field])('rejects dates outside the reviewed months and updated official bytes for %s', trackId => {
  for (const date of ['2026-01-04', '2026-11-28', '2027-02-04', '2028-01-04']) {
    expect(parseNissanTrack(html, { date, now }, trackId)).toMatchObject({
      status: 'unknown', unknownReason: 'outside_published_period', periods: [],
    });
  }
  for (const changed of [html.replace('31日(', '30日('), html.replace('当日受付', '受付中止')]) {
    expect(parseNissanTrack(changed, { date: '2027-01-04', now }, trackId)).toMatchObject({
      status: 'unknown', unknownReason: 'source_changed', periods: [],
    });
  }
});
