import { makeRecord, unknownRecord } from './collectors';
import type { TrackAvailability } from '../../src/model/availability';
import { acquisitionDate, aiFacilities, buildAiPacket } from './ai-sources';
import { aiReadingConfig, digest, readWithLuna } from './ai-runtime';
import { officialFetch, htmlText, decodeEntities } from './ai-source-utils';
import { parsePersonalIcs } from './personal-ics';
import { reviewedHiroshimaReading } from './reviewed-hiroshima';
import { reviewedHakataReading } from './reviewed-hakata';
import { reviewedIshinReading } from './reviewed-ishin';
import { reviewedOginoSchedule } from './reviewed-ogino';
import { reviewedChitaReading } from './reviewed-chita';
import { reviewedSetagayaReading } from './reviewed-setagaya';
import { readHiratsukaTable } from './hiratsuka-table';

export const personalCalendarFacilities = [
  {
    key: 'kobe' as const,
    trackId: 'kobe-sports-park-auxiliary-stadium',
    landing: 'https://www.kobe-park.or.jp/sougou/facilities/auxiliary_field',
    hosts: ['www.kobe-park.or.jp', 'calendar.google.com'],
    calendarId:
      '6839e510499b92515acff5b1a86d68201ee1ad7fd0f714261f0e08a58c18f272@group.calendar.google.com',
  },
  {
    key: 'ichihara' as const,
    trackId: 'ichihara-za-oripri-stadium',
    landing: 'https://vonds.net/access/',
    hosts: ['vonds.net', 'calendar.google.com'],
    calendarId: 'rinkai20112025@gmail.com',
  },
];
export const additionalTrackIds = [
  ...aiFacilities,
  ...personalCalendarFacilities,
].map((c) => c.trackId);
const MAX_CONCURRENT_AI_READINGS = 3;
export async function collectAdditionalAvailability(
  dates: string[],
  options: {
    now?: Date;
    fetchImpl?: typeof fetch;
    apiFetchImpl?: typeof fetch;
    apiKey?: string;
    cacheDirectory?: string;
  } = {},
) {
  const now = options.now ?? new Date();
  const fetchImpl = options.fetchImpl ?? fetch;
  const today = acquisitionDate(now);
  const aiRecords: Promise<TrackAvailability[]>[] = [];
  const activeReadings = new Set<Promise<TrackAvailability[]>>();
  for (const config of aiFacilities) {
    const reading = aiReadingConfig(config.key);
    const base = {
      trackId: config.trackId,
      now,
      url: config.landing,
      landingPageUrl: config.landing,
      publicationFormat: 'structured_html' as const,
      collector:
        config.key === 'hiratsuka' ? 'hiratsuka-official-table' : ['hakata', 'ishin'].includes(config.key)
          ? `reviewed-official-${config.key}`
          : reading.collector,
      parserVersion:
        config.key === 'hiratsuka' ? 'hiratsuka-table-v6' : config.key === 'hakata' ? 'reviewed-hakata-20261102-v5' : config.key === 'ishin' ? 'reviewed-ishin-20261102-v2' : reading.version,
    };
    const unavailable = (
      error: unknown,
      reason: 'extraction_failed' | 'source_changed' | 'fetch_failed' = 'extraction_failed',
    ) => {
      // Deliberately fixed public warning; API/request internals never enter the website.
      console.warn(
        `AI availability ${config.key}: unavailable (${error instanceof Error && /^AI |^Official |^Too many |^.*not found$/.test(error.message) ? error.message : 'source or reading failed'})`,
      );
      return dates.map((date) =>
        config.key === 'setagaya' && date !== today
          ? unknownRecord({ ...base, date, unknownReason: 'outside_published_period' })
          : unknownRecord({
              ...base,
              date,
              unknownReason: reason,
              warnings: [
                '公式資料から利用時間を確認できませんでした。公式情報をご確認ください。',
              ],
            }),
      );
    };
    let packet: Awaited<ReturnType<typeof buildAiPacket>>;
    try {
      // Keep official source requests sequential; only overlap model readings.
      packet = await buildAiPacket(config, dates, now, fetchImpl);
    } catch (error) {
      const fetchFailed = error instanceof TypeError || (error instanceof Error && /Official source HTTP|fetch failed|network|abort|timeout/i.test(error.message));
      aiRecords.push(Promise.resolve(unavailable(error, fetchFailed ? 'fetch_failed' : 'extraction_failed')));
      continue;
    }
    if (activeReadings.size >= MAX_CONCURRENT_AI_READINGS)
      await Promise.race(activeReadings);
    const task = (async (): Promise<TrackAvailability[]> => {
      const oginoSchedule = reviewedOginoSchedule(packet, now);
      const sourceHash = `sha256:${digest(JSON.stringify(packet.sources.map((s) => ({ url: s.url, hash: s.hash }))))}`;
      try {
        const reviewed = readHiratsukaTable(packet) ?? reviewedHakataReading(packet) ?? reviewedIshinReading(packet) ??
          reviewedChitaReading(packet) ?? reviewedSetagayaReading(packet) ?? reviewedHiroshimaReading(packet);
        const chitaClosure = config.key === 'chita' && !packet.sources.some(s => /\.pdf(?:\?|$)/i.test(s.url));
        if ((['hiratsuka', 'hakata', 'ishin'].includes(config.key) || chitaClosure) && !reviewed)
          return unavailable(
            new Error('Official schedule requires human review'),
            'source_changed',
          );
        // Preserve the cached monthly input. Only the special sunset days were excluded.
        const readingPacket = oginoSchedule.size
          ? { ...packet, dates: packet.dates.filter(date => oginoSchedule.get(date)?.status !== 'partially_available') }
          : packet;
        if (oginoSchedule.size)
          console.log(`Availability ogino: verified schedule for ${[...oginoSchedule.keys()].join(', ')}`);
        const result =
          reviewed ??
          (await readWithLuna(readingPacket, {
            apiKey: options.apiKey,
            fetchImpl: options.apiFetchImpl,
            cacheDirectory: options.cacheDirectory,
          }));
        const recordBase = config.key === 'hiroshima' && reviewed
          ? { ...base, collector: 'reviewed-official-hiroshima', parserVersion: 'reviewed-hiroshima-20261227' }
          : base;
        const publishedAt = 'publishedAt' in result && typeof result.publishedAt === 'string' ? result.publishedAt : null;
        console.log(
          `AI availability ${config.key}: ${result.key.startsWith('structured-') ? 'structured official schedule' : result.key.startsWith('reviewed-') ? 'reviewed official schedule' : result.cacheHit ? 'cache hit' : 'one inference'}; valid dates=${result.rows.size}/${readingPacket.dates.length}`,
        );
        const facilityRecords: TrackAvailability[] = [];
        for (const date of dates) {
          const officialOgino = oginoSchedule.get(date);
          if (officialOgino) {
            facilityRecords.push(officialOgino);
            continue;
          }
          const row = result.rows.get(date);
          const rowPublication = config.key === 'hiroshima' && reviewed && date.startsWith('2027-01-')
            ? ('januaryPublishedAt' in reviewed ? reviewed.januaryPublishedAt : null) : publishedAt;
          if (!row || row.status === 'unknown') {
            facilityRecords.push(
              unknownRecord({
                ...recordBase,
                date,
                unknownReason: row
                  ? reviewed &&
                    row.unknown_reason === 'outside_published_period'
                    ? 'outside_published_period'
                    : 'insufficient_information'
                  : packet.dates.includes(date)
                    ? 'extraction_failed'
                    : 'outside_published_period',
                sourceHash,
                publishedAt: rowPublication,
                fetchedAt: now.toISOString(),
                documentId: result.key,
              }),
            );
            continue;
          }
          facilityRecords.push(
            makeRecord({
              ...recordBase,
              date,
              status: row.status,
              url:
                packet.sources.find((s) =>
                  row.evidence.some((e) => e.source === s.name),
                )?.url ??
                packet.sources.find((s) => s.kind === 'image')?.url ??
                packet.sources[0].url,
              sourceHash,
              publishedAt: rowPublication,
              fetchedAt: now.toISOString(),
              documentId: result.key,
              publicationFormat: packet.sources.some((s) =>
                /\.pdf(?:\?|$)/i.test(s.url),
              )
                ? 'pdf'
                : 'structured_html',
              confidence: 'medium',
              periods: row.periods.map((p) => ({
                from: p.start,
                to: p.end,
                status: 'available',
                scope: 'unknown',
                eligibility: 'unknown',
                conditions: [
                  ...row.conditions,
                  ...(p.last_entry ? [`最終入場 ${p.last_entry}`] : []),
                  p.scope,
                ],
              })),
              warnings: [
                ...row.conditions,
                '予定や利用条件は変更されることがあります。お出かけ前に施設の最新情報をご確認ください。',
              ],
            }),
          );
        }
        return facilityRecords;
      } catch (error) {
        return unavailable(error).map(record => oginoSchedule.get(record.date) ?? {...record,evidence:{...record.evidence,sourceHash}});
      }
    })();
    activeReadings.add(task);
    void task.then(
      () => activeReadings.delete(task),
      () => activeReadings.delete(task),
    );
    aiRecords.push(task);
  }
  const records = (await Promise.all(aiRecords)).flat();
  for (const config of personalCalendarFacilities) {
    const base = {
      trackId: config.trackId,
      now,
      url: config.landing,
      landingPageUrl: config.landing,
      publicationFormat: 'calendar_ics' as const,
      collector: `personal-ics-${config.key}`,
      parserVersion: '1.0.0',
    };
    try {
      const landing = await officialFetch(
        config.landing,
        config.hosts,
        fetchImpl,
      );
      const html = decodeEntities(landing.data.toString('utf8'));
      // Calendar ownership is established by the current official embedding, not just a remembered ID.
      const embedded = [
        ...html.matchAll(
          /(?:src|href)=["']([^"']*calendar\.google\.com[^"']*)["']/gi,
        ),
      ].map((m) => m[1]);
      const owns = embedded.some((url) => {
        try {
          return new URL(url).searchParams
            .getAll('src')
            .some(
              (id) =>
                id === config.calendarId ||
                Buffer.from(id, 'base64').toString('utf8') ===
                  config.calendarId,
            );
        } catch {
          return false;
        }
      });
      if (!owns || !/個人利用|一般・個人利用/.test(htmlText(html)))
        throw new Error('Personal calendar ownership changed');
      const url = `https://calendar.google.com/calendar/ical/${encodeURIComponent(config.calendarId)}/public/basic.ics`;
      const source = await officialFetch(url, config.hosts, fetchImpl);
      const text = source.data.toString('utf8');
      const sourceHash = `sha256:${digest(source.data)}`;
      for (const date of dates) {
        const parsed = parsePersonalIcs(text, date, config.key);
        records.push(
          makeRecord({
            ...base,
            date,
            status: parsed.status,
            periods: parsed.periods,
            unknownReason:
              parsed.status === 'unknown' ? 'outside_published_period' : null,
            sourceHash,
            fetchedAt: now.toISOString(),
            confidence: 'high',
            warnings: parsed.warnings,
          }),
        );
      }
    } catch {
      for (const date of dates)
        records.push(
          unknownRecord({
            ...base,
            date,
            unknownReason: 'fetch_failed',
            warnings: ['個人利用カレンダーを確認できませんでした。'],
          }),
        );
    }
  }
  return records;
}
