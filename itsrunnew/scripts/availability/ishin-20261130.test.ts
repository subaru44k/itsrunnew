import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { fullMonths } from './ai-sources';
import { sourceInputs } from './ai-source-utils';
import { reviewedIshinReading } from './reviewed-ishin';
import type { AiPacket } from './ai-runtime';

it.each(['20261130', '20261201'])('accepts the reviewed Ishin notice from %s across the month rollover', async version => {
  const root = 'https://www.ishin100.com/main/';
  const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
  const [notice, november, december] = (await Promise.all([
    sourceInputs('ishin-1', `${root}info_mirasta_kojin_20261130/`, gunzipSync(fixture(`ishin-${version}-notice.html.gz`))),
    sourceInputs('ishin-2', `${root}wp-content/uploads/info_hojyoriku_202611_20261111.png`, fixture('ishin-nov-20261111.png')),
    sourceInputs('ishin-3', `${root}wp-content/uploads/info_hojyoriku_202612_20261130.png`, fixture('ishin-202612-20261130.png')),
  ])).flat();
  const packet: AiPacket = {
    key: 'ishin',
    trackId: 'ishin-centennial-park-auxiliary-stadium',
    name: '維新百年記念公園補助陸上競技場',
    dates: fullMonths(['2026-11-30', '2026-12-30']),
    landingPageUrl: root,
    sources: [notice, november, december],
  };
  const reviewed = reviewedIshinReading(packet);
  expect(reviewed?.rows.size).toBe(61);
  for (const [date, row] of reviewed!.rows) {
    const open = ['2026-11-02', '2026-11-06', '2026-11-12', '2026-11-19', '2026-11-24', '2026-11-30',
      '2026-12-03', '2026-12-07', '2026-12-10', '2026-12-17', '2026-12-21', '2026-12-24', '2026-12-28'].includes(date);
    if (open) {
      expect(row).toMatchObject({ status: 'available', periods: [{ start: '08:30', end: '17:00' }] });
      expect(row.conditions.join()).toContain('利用前日');
      expect(row.conditions.join()).toContain('芝生部分は利用不可');
    } else if (date === '2026-11-16') {
      expect(row).toMatchObject({ status: 'partially_available', periods: [{ start: '13:00', end: '22:00' }] });
    } else {
      expect(row).toMatchObject({
        status: ['2026-11-09', '2026-12-14'].includes(date) ? 'unavailable' : 'unknown',
        periods: [],
      });
    }
  }
  const decemberOnly = { ...packet, dates: fullMonths(['2026-12-01']), sources: [notice, december] };
  expect(reviewedIshinReading(decemberOnly)?.rows.size).toBe(31);
  expect(reviewedIshinReading({ ...packet, sources: [notice, december] })).toBeNull();
  expect(reviewedIshinReading({ ...packet, sources: [notice, november] })).toBeNull();
  for (const source of packet.sources) {
    expect(reviewedIshinReading({
      ...packet,
      sources: packet.sources.map(item => item === source ? { ...item, hash: 'changed' } : item),
    })).toBeNull();
  }
});
