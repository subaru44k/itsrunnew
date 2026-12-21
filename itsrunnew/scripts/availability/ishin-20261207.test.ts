import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import type { AiPacket } from './ai-runtime';
import { fullMonths } from './ai-sources';
import { sourceInputs } from './ai-source-utils';
import { reviewedIshinReading } from './reviewed-ishin';

it.each([
  ['20261214', '20261207', 'official-20261222/ishin.html.gz'],
  ['20261207', '20261214'],
  ['20261214', '20261207'],
])('matches the reviewed %s notice to its own December and January pictures', async (revision, otherRevision, notice) => {
  const root = 'https://www.ishin100.com/main/';
  const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
  const sources = (await Promise.all([
    sourceInputs('notice', root + 'info_mirasta_kojin_20261207/', gunzipSync(fixture(notice ?? `ishin-${revision}-notice.html.gz`))),
    sourceInputs('december', root + 'wp-content/uploads/info_hojyoriku_202612_20261130.png', fixture('ishin-202612-20261130.png')),
    sourceInputs('january', root + `wp-content/uploads/info_hojyoriku_202701_${revision}.png`, fixture(`ishin-202701-${revision}.png`)),
  ])).flat();
  const packet: AiPacket = {
    key: 'ishin',
    trackId: 'ishin-centennial-park-auxiliary-stadium',
    name: '維新百年記念公園補助陸上競技場',
    landingPageUrl: root,
    dates: [...fullMonths(['2026-12-07', '2027-01-06']), '2026-11-30', '2027-02-01'],
    sources,
  };
  const rows = reviewedIshinReading(packet)?.rows;
  expect(rows?.size).toBe(64);
  const openings = [
    '2026-12-03', '2026-12-07', '2026-12-10', '2026-12-17', '2026-12-21', '2026-12-24', '2026-12-28',
    '2027-01-04', '2027-01-07', '2027-01-14', '2027-01-18', '2027-01-21', '2027-01-25', '2027-01-28',
  ];
  const closed = ['2026-12-14', '2027-01-12'];
  for (const date of packet.dates) {
    const row = rows?.get(date);
    if (openings.includes(date)) {
      expect(row, date).toMatchObject({
        status: 'available',
        periods: [{ start: '08:30', end: '17:00', scope: '補助陸上競技場トラック（芝生部分を除く）' }],
      });
      expect(row?.conditions.join(), date).toContain('利用前日');
    } else if (closed.includes(date)) {
      expect(row, date).toMatchObject({ status: 'unavailable', periods: [] });
    } else {
      const inPeriod = date >= '2026-12-01' && date <= '2027-01-31';
      expect(row, date).toMatchObject({
        status: 'unknown', periods: [], unknown_reason: inPeriod ? 'insufficient_information' : 'outside_published_period',
      });
    }
  }
  // The revised January 9 row states reserved hours only. The rest of the day is unconfirmed.
  expect(rows?.get('2027-01-09')).toMatchObject({ status: 'unknown', periods: [], unknown_reason: 'insufficient_information' });
  const otherJanuary = await sourceInputs(
    'january',
    root + `wp-content/uploads/info_hojyoriku_202701_${otherRevision}.png`,
    fixture(`ishin-202701-${otherRevision}.png`),
  );
  expect(reviewedIshinReading({ ...packet, sources: [sources[0], sources[1], ...otherJanuary] })).toBeNull();

  for (const [index, source] of sources.entries()) {
    const changed = sources.map((item, i) => i === index ? { ...source, hash: 'changed' } : item);
    expect(reviewedIshinReading({ ...packet, sources: changed })).toBeNull();
    expect(reviewedIshinReading({ ...packet, sources: sources.filter((_, i) => i !== index) })).toBeNull();
  }
});
