import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createPdfCollector, parseAgeoPdf, extractPdf, pdfSourceConfigs } from './pdf';

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const now = new Date('2026-12-02T01:30:00Z');
const monthDates = (month: string) => Array.from({ length: 31 }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`);

it.each([
  ['2026-12', '1 2 4 6 8 9 10 11 14 15 16 17 18 30', [6, 17, 18]],
  ['2027-01', '3 5 8 12 13 14 15 19 20 21 22 25 26 28 29', [5, 29]],
] as const)('reads only the individual-use time column on all 31 Ageo dates in %s', async (month, publishedDays, afternoons) => {
  const pdf = await extractPdf(fixture(`ageo-${month.replace('-', '')}.pdf`));
  for (const date of monthDates(month)) {
    const day = Number(date.slice(8));
    const record = parseAgeoPdf(pdf, date);
    if (!publishedDays.split(' ').includes(String(day))) {
      expect(record, date).toMatchObject({ status: 'unknown', periods: [] });
      continue;
    }
    expect(record, date).toMatchObject({
      status: 'available',
      periods: [{ from: (afternoons as readonly number[]).includes(day) ? '13:00' : '09:00', to: month === '2027-01' && day === 28 ? '13:00' : '17:00' }],
    });
  }
});

const city = 'https://www.city.ichikawa.lg.jp';
const parks = 'https://www.tokyo-park.or.jp';
const wadaboriNews = `${parks}/park/wadabori/news/2026/wada_sch_11_13.html`;
const kohnodaiPdf = `${city}/uploaded/attachment/62358.pdf`;
const sources = new Map<string, string | Uint8Array>([
  [`${city}/page/4185.html`, '<span>更新日：2026年11月28日</span>「使用時間」以外を一般開放いたします <a href="/uploaded/attachment/62358.pdf">1月使用予定表</a>'],
  [kohnodaiPdf, fixture('kohnodai-202701.pdf')],
  [`${parks}/park/wadabori/news/index.html`, `<a href="${wadaboriNews}">第１・第２競技場 12月・1月の団体貸切等予定について</a>`],
  [wadaboriNews, '<a href="/first.pdf">第１競技場（和田堀）1月の予定表</a><a href="/second.pdf">第２競技場（済美山運動場）1月の予定表</a>'],
  [`${parks}/first.pdf`, fixture('wadabori-first-202701.pdf')],
  [`${parks}/second.pdf`, fixture('wadabori-second-202701.pdf')],
]);

function collector(changed?: string) {
  return createPdfCollector(async input => {
    const url = String(input);
    const source = sources.get(url);
    if (typeof source === 'string') return new Response(url === changed ? source.replace('一般開放いたします', '施設にお問い合わせください') : source);
    if (!source) return new Response(null, { status: 404 });
    return new Response(url === changed ? new Uint8Array([...source, 10]) : new Uint8Array(source));
  });
}

it('keeps all 31 official Kohnodai January dates closed through the year rollover', async () => {
  const config = pdfSourceConfigs.find(item => item.trackId === 'ichikawa-kohnodai-athletic-stadium')!;
  const checked = collector();
  for (const date of monthDates('2027-01')) {
    const day = Number(date.slice(8));
    const row = await checked.collect(config, date, now);
    expect(row.status, date).toBe('unavailable');
    expect(row.periods.map(period => [period.from, period.to]), date).toEqual(
      day <= 4 || day === 25 ? [[null, null]]
        : [9, 10, 11, 16].includes(day) ? [['09:00', '17:00'], ['17:00', '21:00']]
        : [['09:00', [5, 12, 13, 18].includes(day) ? '17:00' : '21:00']],
    );
  }
  await expect(checked.collect(config, '2027-02-01', now)).rejects.toMatchObject({ reason: 'schedule_not_published' });
  await expect(collector(kohnodaiPdf).collect(config, '2027-01-01', now)).rejects.toMatchObject({ reason: 'source_changed' });
  await expect(collector(config.landingPageUrl).collect(config, '2027-01-01', now)).rejects.toMatchObject({ reason: 'schedule_not_published' });
});

it.each([
  ['wadabori-park-first-track', 'UU UU UU UA AA AA AU UA UU UU UU AA AA AU UA AA UU AA AA AA AU UA UU UU AA AA AA AU UA UU UU'],
  ['wadabori-park-seibiyama-track', 'UU UU UU UU AA AA AA AA AA UU AA UU AA AA AA AA AU UU AA AA AA AA AU UU UU AA AA AA AA AU AU'],
])('reads all 62 January slots and preserves field and lunch restrictions for %s', async (id, codes) => {
  const config = pdfSourceConfigs.find(item => item.trackId === id)!;
  const checked = collector();
  const dates = monthDates('2027-01');
  for (const [index, expected] of codes.split(' ').entries()) {
    const row = await checked.collect(config, dates[index], now);
    expect(row.periods.map(period => period.status === 'available' ? 'A' : 'U').join(''), row.pdfUrl + dates[index]).toBe(expected);
    expect(row.periods.map(period => [period.from, period.to])).toEqual([['09:00', '12:00'], ['13:00', '17:00']]);
    if (id.includes('seibiyama') && [5, 6].includes(index + 1))
      expect(row.periods[0].conditions[0]).toContain(index === 4 ? 'トラックのみ' : 'トラック・フィールドとも');
    if (id.includes('seibiyama') && [4, 24].includes(index + 1))
      expect(row.warnings).toContain('12:00〜13:00も含め利用不可。');
  }
  const path = id.includes('seibiyama') ? '/second.pdf' : '/first.pdf';
  await expect(collector(parks + path).collect(config, '2027-01-01', now)).rejects.toMatchObject({ reason: 'source_changed' });
});

it('applies the January first-track revision only to Tuesday afternoons', async () => {
  const config = pdfSourceConfigs.find(item => item.trackId === 'wadabori-park-first-track')!;
  const revised = createPdfCollector(async input => {
    const url = String(input);
    if (url === parks + '/first.pdf') return new Response(new Uint8Array(fixture('wadabori-first-202701-revised.pdf')));
    return new Response(String(sources.get(url.replace('2027/wada_sch_27_1_2', '2026/wada_sch_11_13')) ?? '').replace('2026/wada_sch_11_13', '2027/wada_sch_27_1_2'));
  });
  const old = collector();
  for (const date of monthDates('2027-01')) {
    const previous = await old.collect(config, date, now);
    const current = await revised.collect(config, date, new Date('2027-01-01T03:00:00Z'));
    expect(current.periods.map(p => p.status), date).toEqual([5, 12, 19, 26].includes(Number(date.slice(-2)))
      ? ['available', 'unavailable'] : previous.periods.map(p => p.status));
  }
});
