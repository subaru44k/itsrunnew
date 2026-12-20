import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { collectAvailability, parseYumenoshima } from './collectors';
import { sourceUrls } from './config';
const html = readFileSync(new URL('./fixtures/yumenoshima-two-week.html', import.meta.url), 'utf8');
const now = new Date('2026-10-25T03:00:00Z');
const parse = (date: string, text = html) => parseYumenoshima(text, { date, now });
describe('Yumenoshima official two-week schedule', () => {
  it('expands merged cells and distinguishes full, partial and closed days', () => {
    expect(parse('2026-10-28').status).toBe('available');
    expect(parse('2026-10-25').status).toBe('unavailable');
    expect(parse('2026-10-26').status).toBe('unavailable');
    expect(parse('2026-10-27')).toMatchObject({ status: 'partially_available', periods: [
      { from: '09:00', to: '13:00', status: 'available' },
      { from: '13:00', to: '17:00', status: 'unavailable' },
      { from: '17:00', to: '21:00', status: 'available' },
    ] });
    expect(parse('2026-10-29').periods.map(p => p.status)).toEqual(['unavailable', 'unavailable', 'available']);
  });
  it('recognizes the winter evening closure in the official December 1 row', () => {
    const winterHtml = readFileSync(new URL('./fixtures/yumenoshima-20261118.html', import.meta.url), 'utf8');
    const context = { date: '2026-12-01', now: new Date('2026-11-18T00:00:00Z') };
    expect(parseYumenoshima(winterHtml, context)).toMatchObject({
      status: 'partially_available',
      periods: [
        { from: '09:00', to: '13:00', status: 'unavailable', conditions: ['exclusive_use'] },
        { from: '13:00', to: '17:00', status: 'available', conditions: [] },
        { from: '17:00', to: '21:00', status: 'unavailable', conditions: ['explicit_official_unavailable'] },
      ],
    });
    const unconfirmed = winterHtml.replace('>休場</td>', '>休場予定</td>');
    expect(parseYumenoshima(unconfirmed, context).periods[2].status).toBe('unknown');
    expect(parseYumenoshima(winterHtml, { ...context, date: '2026-12-02' })).toMatchObject({
      status: 'unknown', unknownReason: 'outside_published_period',
    });
  });
  it('keeps special events and unpublished dates unknown', () => {
    expect(parse('2026-11-03')).toMatchObject({ status: 'unknown', unknownReason: 'insufficient_information' });
    expect(parse('2026-11-07')).toMatchObject({ status: 'unknown', unknownReason: 'outside_published_period' });
    expect(parseYumenoshima(html, { date: '2026-11-07', now: new Date('2026-11-07T03:00:00Z') })).toMatchObject({ status: 'unknown', unknownReason: 'source_stale' });
  });
  it('reads the official replacement that starts tomorrow and keeps unpublished dates unknown', () => {
    const nextTable = gunzipSync(readFileSync(new URL('./fixtures/yumenoshima-20261127.html.gz', import.meta.url))).toString();
    const now = new Date('2026-11-27T11:29:45.920Z');
    const parse = (date: string, collectedAt = now) => parseYumenoshima(nextTable, { date, now: collectedAt });
    const expected = [
      ['2026-11-28', 'unavailable', 'UUU'],
      ['2026-11-29', 'unavailable', 'UUU'],
      ['2026-11-30', 'available', 'AAA'],
      ['2026-12-01', 'partially_available', 'UAU'],
      ['2026-12-02', 'available', 'AAA'],
      ['2026-12-03', 'partially_available', 'AAU'],
      ['2026-12-04', 'available', 'AAA'],
      ['2026-12-05', 'unavailable', 'UUU'],
      ['2026-12-06', 'unavailable', 'UUU'],
      ['2026-12-07', 'available', 'AAA'],
      ['2026-12-08', 'unavailable', 'UUU'],
      ['2026-12-09', 'available', 'AAA'],
      ['2026-12-10', 'unavailable', 'UUU'],
      ['2026-12-11', 'available', 'AAA'],
    ];
    for (const [date, status, slots] of expected) {
      const record = parse(date);
      expect(record.status).toBe(status);
      expect(record.periods.map(p => [p.from, p.to])).toEqual([['09:00', '13:00'], ['13:00', '17:00'], ['17:00', '21:00']]);
      expect(record.periods.map(p => p.status === 'available' ? 'A' : p.status === 'unavailable' ? 'U' : '?').join('')).toBe(slots);
      expect(record.warnings.join()).toContain('終了時間の1時間前');
    }
    for (const date of ['2026-11-27', '2026-12-12']) {
      expect(parse(date)).toMatchObject({ status: 'unknown', unknownReason: 'outside_published_period', periods: [] });
    }
    for (const time of ['2026-11-26T11:00:00Z', '2026-12-12T00:00:00Z']) {
      expect(parse('2026-11-28', new Date(time))).toMatchObject({ status: 'unknown', unknownReason: 'source_stale', periods: [] });
    }
  });
  it('marks the six official year-end rows closed across the year boundary', () => {
    const yearEndHtml = gunzipSync(readFileSync(new URL('./fixtures/yumenoshima-20261220.html.gz', import.meta.url))).toString();
    const now = new Date('2026-12-20T08:30:00Z');
    for (const date of ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']) {
      const record = parseYumenoshima(yearEndHtml, { date, now });
      expect(record.status, date).toBe('unavailable');
      expect(record.periods).toHaveLength(3);
      expect(record.periods.every(period => period.status === 'unavailable' && period.conditions.includes('年末年始休場日'))).toBe(true);
    }
    expect(parseYumenoshima(yearEndHtml, { date: '2027-01-04', now }).unknownReason).toBe('outside_published_period');
    const tentative = yearEndHtml.replaceAll('年末年始休場日', '年末年始休場予定');
    expect(parseYumenoshima(tentative, { date: '2027-01-01', now }).status).toBe('unknown');
  });
  it('validates table structure, duplicate dates and weekdays', () => {
    for (const broken of [html.replace('colspan="3"', 'colspan="4"'), html.replace('10/25(日)', '10/24(土)'), html.replace('10/25(日)', '10/25(月)'), html.replace('9:00-13:00', '8:00-13:00'), html.replace('colspan="3"', 'rowspan="2"'), html + html]) {
      expect(() => parse('2026-10-25', broken)).toThrow();
    }
  });
  it('resolves year rollover from collection date and validates calendar dates', () => {
    const table = '<h3>夢の島競技場</h3><table class="schedule-order__table"><tr><td></td><td>9:00-13:00</td><td>13:00-17:00</td><td>17:00-21:00</td></tr><tr><td>12/31(木)</td><td colspan="3">個人</td></tr><tr><td>1/1(金)</td><td colspan="3">休場日</td></tr></table>';
    expect(parseYumenoshima(table, { date: '2027-01-01', now: new Date('2026-12-31T03:00:00Z') }).status).toBe('unavailable');
    expect(parseYumenoshima(table, { date: '2027-01-01', now: new Date('2027-01-01T03:00:00Z') }).status).toBe('unavailable');
  });
  it('integrates one source record with provenance and handles fetch/parse failure', async () => {
    for (const mode of ['ok', 'network', 'broken']) {
      const fetchImpl = (async (url: string | URL | Request) => {
        if (String(url) === sourceUrls.yumenoshima) {
          if (mode === 'network') throw new TypeError('network unavailable');
          return new Response(mode === 'ok' ? html : '<p>missing schedule</p>');
        }
        throw new TypeError('unrelated source');
      }) as typeof fetch;
      const rows = (await collectAvailability('2026-10-27', { now, fetchImpl })).filter(r => r.trackId === 'koto-yumenoshima-athletic-stadium');
      expect(rows).toHaveLength(1);
      expect(rows[0].source.url).toBe(sourceUrls.yumenoshima);
      if (mode === 'ok') {
        expect(rows[0].status).toBe('partially_available');
        expect(rows[0].evidence.sourceHash).toMatch(/^sha256:/);
        expect(rows[0].freshness.fetchedAt).toBe(now.toISOString());
      } else expect(rows[0].unknownReason).toBe(mode === 'network' ? 'fetch_failed' : 'parse_failed');
    }
  });
});
