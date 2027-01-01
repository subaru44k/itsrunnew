import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { collectAdditionalAvailability } from './additional';
import { digest, readWithLuna } from './ai-runtime';
import { aiFacilities } from './ai-sources';

vi.mock('./ai-runtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./ai-runtime')>()),
  readWithLuna: vi.fn(),
}));

// The fixture exercises official link selection and raw PDF verification.
// Rasterization itself is covered by the production collector.
vi.mock('./ai-source-utils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./ai-source-utils')>();
  return {
    ...actual,
    sourceInputs: async (name: string, url: string, data: Buffer) =>
      url.endsWith('.pdf')
        ? [{ name, url, kind: 'image', content: 'rendered-page', hash: digest('rendered-page') }]
        : actual.sourceInputs(name, url, data),
  };
});

const config = aiFacilities.find(facility => facility.key === 'ogino')!;
const decemberDates = ['2026-12-29', '2026-12-30', '2026-12-31'];
const fixtures = [
  {
    version: '20261120', uploadMonth: '11', publishedAt: '2026-11-20', months: '11月-12月',
    specialDates: decemberDates, followingDate: '2027-01-01',
  },
  {
    version: '20261205', uploadMonth: '11', publishedAt: '2026-12-05', months: '12月-1月',
    specialDates: [...decemberDates, '2027-01-01', '2027-01-02', '2027-01-03'], followingDate: '2027-01-04',
  },
  {
    version: '20261220', uploadMonth: '12', publishedAt: '2026-12-20', months: '12月-1月',
    specialDates: [...decemberDates, '2027-01-01', '2027-01-02', '2027-01-03'], followingDate: '2027-01-04',
  },
];
const now = new Date('2026-12-28T00:00:00Z');

describe.each(fixtures)('荻野の確認済み特別開場 $version', ({ version, uploadMonth, publishedAt, months, specialDates, followingDate }) => {
  const landing = gunzipSync(readFileSync(new URL(`./fixtures/ogino-${version}-landing.html.gz`, import.meta.url)));
  const schedule = new URL(`https://ogino-park.jp/db/wp-content/uploads/2026/${uploadMonth}/競技場予定表（${months}）_${version}.pdf`).href;
  const pdf = readFileSync(new URL(`./fixtures/ogino-${version}.pdf`, import.meta.url));
  const dates = ['2026-12-28', ...specialDates, followingDate];

  async function collect(document = pdf, requested = dates) {
    const fetchImpl: typeof fetch = async url => {
      if (String(url) === config.landing) return new Response(new Uint8Array(landing));
      if (String(url) === schedule) return new Response(new Uint8Array(document));
      return new Response(null, { status: 404 });
    };
    return (await collectAdditionalAvailability(requested, { now, fetchImpl })).filter(record => record.trackId === config.trackId);
  }

  it('uses the explicit track cross only on Jan 30 in the verified Dec 20 edition', async () => {
    const read = vi.mocked(readWithLuna);
    read.mockReset().mockRejectedValue(new Error('reading unavailable'));
    const days = ['2027-01-29', '2027-01-30', '2027-01-31'];
    const records = await collect(pdf, days);
    expect(records.map(r => r.status)).toEqual([
      'unknown', version === '20261220' ? 'unavailable' : 'unknown', 'unknown',
    ]);
    if (version !== '20261220') return;
    expect(records[1]).toMatchObject({
      evidence: { sourceHash: 'sha256:' + digest(pdf) },
      periods: [{ from: null, to: null, status: 'unavailable', scope: 'full_track' }],
    });
    expect(read.mock.calls[0][0].dates).toContain(days[1]);
    const revised = await collect(Buffer.concat([pdf, Buffer.from('\n% revised')]), days);
    expect(revised[1].status).toBe('unknown');
  });

  it('keeps every verified sunset period and sends only the other dates to Luna', async () => {
    const read = vi.mocked(readWithLuna);
    read.mockReset().mockResolvedValue({
      key: 'ordinary-schedule',
      cacheHit: false,
      usage: null,
      rows: new Map([['2026-12-28', {
        id: 'ogino-2026-12-28', date: '2026-12-28', status: 'unavailable',
        periods: [], conditions: ['休場日'], evidence: [], unknown_reason: null,
      }]]),
    });

    const records = await collect();
    expect(records.map(record => record.date)).toEqual(dates);
    expect(records.map(record => record.status)).toEqual([
      'unavailable', ...specialDates.map(() => 'partially_available'), 'unknown',
    ]);
    expect(read).toHaveBeenCalledTimes(1);
    expect(read.mock.calls[0][0].dates).toHaveLength(62 - specialDates.length);
    expect(read.mock.calls[0][0].dates).toEqual(expect.arrayContaining([dates[0], followingDate]));
    for (const record of records.slice(1, -1)) {
      expect(read.mock.calls[0][0].dates).not.toContain(record.date);
      expect(record.periods).toEqual([{
        from: '09:00', to: null, status: 'available', scope: 'full_track', eligibility: 'public',
        conditions: ['09:00〜日没まで', 'track_only', '備品の貸出なし'],
      }]);
      expect(record.source).toMatchObject({ url: schedule, publishedAt });
      expect(record.evidence.sourceHash).toBe(`sha256:${digest(pdf)}`);
    }
  });

  it('keeps the verified dates through a reading failure and rejects changed PDF bytes at the same URL', async () => {
    const read = vi.mocked(readWithLuna);
    read.mockReset().mockRejectedValue(new Error('AI request failed'));

    const records = await collect();
    expect(records.filter(record => record.status === 'partially_available').map(record => record.date)).toEqual(specialDates);

    const changed = await collect(Buffer.concat([pdf, Buffer.from('\n% revised')]));
    expect(changed.every(record => record.status === 'unknown')).toBe(true);
    expect(read.mock.calls[1][0].dates).toEqual(expect.arrayContaining(specialDates));
  });
});
