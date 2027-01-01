import { createHash } from 'node:crypto';

// The official month tables have no printed year. Only the specific months
// and years verified for each source revision are covered.
const reviewedHash = '225478a5a00d22f2aeba985add74d59d0adc556d3363c5c757d8cde8213e66f4';
const decemberHash = 'd0595231534c7f6d8c307d37e6c73510d85bcbf23bf64ad16b56ca37d4e74111';
const decemberRolloverHash = '470fc3202af54b956812cd57222f94f5be4b8e8b282bccf502fba6ea5d197199';
const januaryPublishedHash = 'c9370d46a3485d0fd4215dbd25e67a4f0b94a6440c8c9370dc674f04f1d28a59';
const januaryRolloverHash = 'b453ec63432c7601e903deb02dede961c5302d203d6b900151eaa348fdce2e82';
const evening = ['17:00', '21:00'] as const;
const winterMorning = ['09:00', '12:00'] as const;
const winterAfternoon = ['13:00', '16:00'] as const;

export function reviewedNissanTable(html: string, date: string, trackId: string) {
  const hash = createHash('sha256').update(html).digest('hex');
  const november = hash === reviewedHash || hash === decemberHash;
  const rollover = hash === januaryRolloverHash;
  const january = hash === januaryPublishedHash || rollover;
  const december = hash === decemberHash || hash === decemberRolloverHash || hash === januaryPublishedHash;
  if (!november && !december && !january) return null;
  const stadium = trackId === 'nissan-stadium-track';
  if (!stadium && trackId !== 'nissan-field-kozukue') return null;
  const novemberDates = stadium ? ['2026-11-09', '2026-11-27'] : ['2026-11-23', '2026-11-28'];
  let periods: ReadonlyArray<readonly [string, string]> = [];
  if (november && novemberDates.includes(date)) {
    periods = [stadium ? evening : winterAfternoon];
  } else if (december && date.startsWith('2026-12-')) {
    if (stadium && ['2026-12-04', '2026-12-07', '2026-12-14', '2026-12-28'].includes(date)) periods = [evening];
    if (!stadium && ['2026-12-12', '2026-12-26'].includes(date)) periods = [winterMorning, winterAfternoon];
    if (!stadium && date === '2026-12-19') periods = [winterAfternoon];
  } else if (january && stadium) {
    if (['2027-01-04', '2027-01-08', '2027-01-18', '2027-01-22', '2027-01-25'].includes(date)) periods = [evening];
    if (['2027-01-11', '2027-01-31'].includes(date)) periods = [winterAfternoon];
  }
  const inMonth = (november && /^2026-11-(?:0[1-9]|[12]\d|30)$/.test(date))
    || (december && /^2026-12-(?:0[1-9]|[12]\d|3[01])$/.test(date))
    || (january && /^2027-01-(?:0[1-9]|[12]\d|3[01])$/.test(date));
  const parserVersion = rollover ? 'nissan-reviewed-20270101'
    : january ? 'nissan-reviewed-20261208'
    : hash === decemberRolloverHash ? 'nissan-reviewed-20261201'
    : december ? 'nissan-reviewed-20261121' : 'nissan-reviewed-20261113';
  return {
    periods,
    unknownReason: inMonth ? 'insufficient_information' as const : 'outside_published_period' as const,
    parserVersion,
    warnings: [
      'エントリーシステムメンテナンス中は事前申し込み不要・当日受付。直接受付窓口へお越しください。',
      '受付は各部開始5分前から、終了1時間前まで。先着200名・時間入れ替え制です。',
      '短距離・中長距離のみ。芝生・1レーンは利用不可。備品の持ち込み・貸出はなく、ハードル走・走り幅跳び・三段跳びはできません。',
      stadium ? '2〜5レーンは中長距離・ジョギング・ウォーキング、6〜9レーンは短距離。' : '2〜5レーンは中長距離・ジョギング・ウォーキング、6〜8レーンは短距離。',
      'スパイクは9mm以下の平行ピンのみ。付き添い入場・チームや団体での申し込みはできません。',
      '急きょ利用中止やトラックの一部閉鎖になる場合があります。',
    ],
  };
}
