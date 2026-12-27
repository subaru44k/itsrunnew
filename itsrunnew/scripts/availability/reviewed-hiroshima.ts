import { digest, validDate, type AiPacket, type AiRow } from './ai-runtime';

const landing = 'https://www.sports-or.city.hiroshima.jp/facilities/kouiki';
const assets = 'https://www.sports-or.city.hiroshima.jp/application/files';
const calendar = `${assets}/1517/9558/2432/2.png`;
const januaryCalendar = `${assets}/6417/9817/9261/2.png`;
const januaryNotice = `${landing}/info/1yue-bu-zhu-jing-ji-chang-ge-ren-li-yong-ke-neng-ri-noozhi-rase`;
const januaryEvenings = new Set([4, 5, 9, 10, 11, 16, 17, 24]);
const datedSchedule = `${assets}/6617/9523/0209/kouiki202612.pdf`;
const januarySchedule = `${assets}/3617/9783/1179/kouiki202701.pdf`;
const januaryHash = 'f2580b627d55d5d26eeb6fe712313fc835bc8ec65b633acde7009cc84b24041c';
const policy = `${landing}/use/senyo-2`;
const notice = `${landing}/info/12yue-bu-zhu-jing-ji-chang-ge-ren-li-yong-ke-neng-ri-noozhi-rase`;
const scheduleNavigation = /^スケジュール\n(?:(?:[1-9]|1[0-2])月\n)+他施設のスケジュール$/m;
const expectedSources = new Map([
  [policy, '3bbeab2c9b4a1aa37cea349ccfb375393d98436f69ad9996577e0ff8d296345d'],
  [notice, '4106933062e0d8814a2d4409066cd388b173540e3e302190a564324c8f119210'],
  [calendar, '2983de69e98600dff85f82e35fa692a28cbd51d32061e8b911ddd92bf574ae47'],
  [`${assets}/4217/9558/2382/4.png`, '678c54803006c10e16265da65a171aa5f84d1ed2c2927bde1f350f8276f6e4d5'],
  [datedSchedule, 'c0ac25daf7a8b8a55d83893c4b77a566917f2d8e43a5acf2a15bbbf6228e0f0c'],
  [landing, '60271e3510a8dba736af3c06b33784b73914601858adf7bd65f7d5bee7fe08b1'],
]);
const closedDays = new Set([3, 10, 17, 24, 29, 30, 31]);
const fullDays = new Set([1, 2, 4, 7, 8, 15, 16, 18, 21, 26, 27, 28]);
const useConditions = [
  '事前予約不要。利用前に陸上競技場の管理事務所で利用料（大人220円、高校生以下110円）をお支払いください。',
  '1・2レーンは長距離（1レーンはなるべく使用を控える）、3・4レーンは短距離、5・6レーンはハードル。芝生帯は立入・利用不可。',
  '陸上種目のみ。跳躍は走幅跳・三段跳、投てきは砲丸投のフォーム練習のみで実投不可。21時までに退場。',
  '予定が急に変わる場合があります。利用前の電話確認を推奨します。',
];

export function reviewedHiroshimaReading(packet: AiPacket) {
  const january = packet.sources.find(source => source.url === januarySchedule);
  const expected = new Map(expectedSources);
  if (january) expected.set(januarySchedule, januaryHash);
  const personal = packet.sources.find(source => source.url === januaryCalendar);
  if (personal) {
    if (!january) return null;
    expected.set(januaryNotice, '448d54812b40e2302e0a8840d70171b726ee5dbaed26bc1a992cde2e2e6c6098');
    expected.set(januaryCalendar, 'cbdcd9f91d0a38ea868feb61246bab638407154f833cbc5b63c703008c63fa24');
    expected.set(`${assets}/4217/9817/9311/3.png`, '3e25f36e15158dc87765d33c2b265cac36100a7e9bcbb08c357f7ca66b9a20ad');
    expected.set(landing, '37ba57d69525b3a2e04f9320a1b33b105d8a144c84a5e1964a568e95bb111c12');
    if (!packet.dates.some(date => date.startsWith('2026-12-'))) {
      for (const url of [notice, calendar, datedSchedule, `${assets}/4217/9558/2382/4.png`]) expected.delete(url);
    }
  }
  if (packet.key !== 'hiroshima' || packet.trackId !== 'hiroshima-koiki-park-auxiliary-stadium' ||
      packet.landingPageUrl !== landing || packet.sources.length !== expected.size) return null;
  const seen = new Set<string>();
  for (const source of packet.sources) {
    const url = source.name === 'hiroshima-notice-publication.txt' && source.url === `${landing}/info` ? landing : source.url;
    let hash = url === datedSchedule || url === januarySchedule ? source.originalPdfHash : source.hash;
    if (url === policy || url === notice) {
      if (source.kind !== 'text' || digest(source.content) !== source.hash) return null;
      // The shared navigation rotates monthly PDF links. The selected dated
      // PDF, notice date, calendar, and rules are verified independently.
      hash = digest(source.content.replace(scheduleNavigation, 'スケジュール\n他施設のスケジュール'));
    }
    if (seen.has(url) || expected.get(url) !== hash || !hash) return null;
    seen.add(url);
  }
  const schedule = packet.sources.find(source => source.url === calendar)!;
  const rows = new Map<string, AiRow>();
  for (const date of packet.dates) {
    // The events grid gives explicit closures only. Empty cells do not establish public access.
    if (january && /^2027-01-(01|02|03|07|14|21|28)$/.test(date)) {
      rows.set(date, {
        id: `hiroshima-${date}`, date, status: 'unavailable', periods: [],
        conditions: ['補助競技場の休場日。'],
        evidence: [{ source: january.name, location: `令和9年1月行事予定・補助競技場 ${date.slice(-2)}日`, quote_or_symbol: '休場日' }],
        unknown_reason: null,
      });
      continue;
    }
    if (personal && date.startsWith('2027-01-') && validDate(date)) {
      const day = Number(date.slice(-2));
      const split = day === 20 || day === 27;
      const evening = januaryEvenings.has(day);
      const ranges = split ? [['09:00', '13:00'], ['17:00', '21:00']] : [[evening ? '17:00' : '09:00', '21:00']];
      rows.set(date, {
        id: `hiroshima-${date}`, date, status: split || evening ? 'partially_available' : 'available',
        periods: ranges.map(([start, end]) => ({ start, end, scope: '補助競技場トラック', last_entry: null })),
        conditions: useConditions, unknown_reason: null,
        evidence: [{ source: personal.name, location: `2027年1月個人利用カレンダー・${day}日`,
          quote_or_symbol: ranges.map(([a, b]) => `${Number(a.slice(0, 2))}時〜${b.slice(0, 2)}時`).join('、') }],
      });
      continue;
    }
    if (!date.startsWith('2026-12-') || !validDate(date)) {
      rows.set(date, {
        id: `hiroshima-${date}`, date, status: 'unknown', periods: [], conditions: [], evidence: [],
        unknown_reason: 'outside_published_period',
      });
      continue;
    }
    const day = Number(date.slice(-2));
    const closed = closedDays.has(day);
    const full = fullDays.has(day);
    const start = full ? '09:00' : day === 9 ? '12:00' : '17:00';
    rows.set(date, {
      id: `hiroshima-${date}`, date,
      status: closed ? 'unavailable' : full ? 'available' : 'partially_available',
      periods: closed ? [] : [{ start, end: '21:00', scope: '補助競技場トラック', last_entry: null }],
      conditions: closed ? ['補助競技場の休場日。'] : useConditions,
      evidence: [{
        source: schedule.name, location: `2026年12月個人利用カレンダー・${day}日`,
        quote_or_symbol: closed ? '休場日' : `${Number(start.slice(0, 2))}時〜21時`,
      }],
      unknown_reason: null,
    });
  }
  return {
    rows, januaryPublishedAt: personal ? '2026-12-23' : null, publishedAt: '2026-12-01', cacheHit: false, usage: null,
    key: `reviewed-hiroshima-20261227-${digest(JSON.stringify([...expected]))}`,
  };
}
