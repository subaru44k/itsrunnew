import { digest, type AiPacket, type AiRow } from './ai-runtime';

const root = 'https://www.ishin100.com/main/';
const notice = `${root}info_mirasta_kojin_20261005/`;
const repair = `${root}info_hojyo_track_syuzzen_kouji_20261019/`;
const october = `${root}wp-content/uploads/info_hojyoriku_class_202610_230261013_1.png`;
const november = `${root}wp-content/uploads/info_hojyoriku_202611_20261005.png`;
const repairText = `${root}wp-content/uploads/info_hojyo_track_syuzzen_kouji_20261019-content.png`;
const repairMap = `${root}wp-content/uploads/info_hojyo_track_syuzzen_kouji_20261019.png`;
const reviewed = new Map([
  [notice, '4dc92cf0453923b76d1086a9184c12340b406d9e1860956c5101b7d5c7736a7a'],
  [october, '79cf1a09a92c59cfb24e08e4efd4689c8283fdb97b89a771e80912b306c4c2a7'],
  [november, '8e2c1eaf45400f9a5735a1381bd717dad1ba8403c757dbaa57f0e256af73ab41'],
  [repair, '2f48ce6508efb216837c21d6506c8abc15b1b3a5dfa5e3d9c4be79af02d0a3a8'],
  [repairText, '3fce558458d3c018a3a723ad71aa889512abfb31c9bd28b78fab9c6fc5f3ef39'],
  [repairMap, '58fe55b009b85330c4b4acb9e4e65df2d7909490dcf6fa8e67024aa45f5a9a5e'],
]);
const repairConditions = [
  '11月26〜28日は100m・110mスタートの一部修繕。直線練習は逆走コースの5・6・7・8レーンのみ。200m・400m・中長距離の練習は通常どおり。',
];
const novemberNotice = `${root}info_mirasta_kojin_20261102/`;
const revisedNovember = `${root}wp-content/uploads/info_hojyoriku_202611_20261102.png`;
const december = `${root}wp-content/uploads/info_hojyoriku_202612_20261102.png`;
const november30Notice = `${root}info_mirasta_kojin_20261130/`;
const revisedDecember = `${root}wp-content/uploads/info_hojyoriku_202612_20261130.png`;
const december7Notice = `${root}info_mirasta_kojin_20261207/`;
const january = `${root}wp-content/uploads/info_hojyoriku_202701_20261207.png`;
const revisedJanuary = `${root}wp-content/uploads/info_hojyoriku_202701_20261214.png`;
const december14NoticeHash = '6408eefeb41566e6feed2f5941c204223a7432014f0f520bafc6d24a95d615b3';
const revisedDecemberHash = '8af4d13e02924a2deca1840e0d2436455e85ccc4b00929bbe47ec46fa17d1d9a';
const december7Reviewed = new Map([
  [december7Notice, '3e666bd4b1f1bbadbc2ad306f04061f76fd7f9586e8421552b58eae90d8ba468'],
  [revisedDecember, revisedDecemberHash],
  [january, '5a521e5d2b6f59877aa75a55957cac1fdb70cdd53b8e5b5931810a9225b28839'],
]);
const december14Reviewed = new Map([
  [december7Notice, december14NoticeHash],
  [revisedDecember, revisedDecemberHash],
  [revisedJanuary, '0e6552dad39ada4df543fccb84fa9db4794e2593bb2c163504b58062128c12f9'],
]);
const novemberReviewed = new Map([
  [novemberNotice, 'c9f64c31eaa696c03a7811a529a3c7e14505dd92ce3abeceb5698e0fb652bfcb'],
  [revisedNovember, '4ed87a8b277994c2522980a8cbd60ed5b53c13108cbca79ea7d8b0c648a4de48'],
  [december, '8c27eb69fb616ad355f0809b9c65447463421edbee02ffbffc1ad265b6ce7486'],
  [repair, 'ca87efc603301134c4cd07e33f6828ab8d0b65c0770066672856f170b0970bb8'],
  [repairText, reviewed.get(repairText)!],
  [repairMap, reviewed.get(repairMap)!],
]);

/** Finite human review: exact current official inputs, never an AI/cache fallback. */
export function reviewedIshinReading(packet: AiPacket) {
  if (packet.key !== 'ishin' || packet.trackId !== 'ishin-centennial-park-auxiliary-stadium' || packet.landingPageUrl !== root) return null;
  const urls = new Set(packet.sources.map(s => s.url));
  const november11Notice = `${root}info_mirasta_kojin_20261111/`;
  const november11Image = `${root}wp-content/uploads/info_hojyoriku_202611_20261111.png`;
  const december7 = urls.has(december7Notice);
  // The December 14 revision reused the December 7 notice URL.
  const noticeHashes = [
    december14NoticeHash,
    // December 22: only the adjacent article's New!! badge disappeared.
    '4bd299fe5b497f801345d7a5b60aeca4624ce926bd9c175cdc9d3b1b28900fd3',
  ];
  const december14 = packet.sources.some(s => s.url === december7Notice && noticeHashes.includes(s.hash));
  const november30 = urls.has(november30Notice);
  const november11 = urls.has(november11Notice);
  const usesNovember11Image = november30 || november11;
  const activeNotice = december7 ? december7Notice : november30 ? november30Notice : november11 ? november11Notice : novemberNotice;
  const activeNovember = usesNovember11Image ? november11Image : revisedNovember;
  const activeDecember = december7 || november30 ? revisedDecember : december;
  const revised = december7 || usesNovember11Image || urls.has(novemberNotice);
  const expected = revised ? novemberReviewed : reviewed;
  const currentNoticeHash = 'ff39cb297dd973d0d334d16aef28ebdafac7fd01b559eddf12f81df7aa3ab48a';
  const matches = (s: AiPacket['sources'][number]) => {
    if (december14 && s.url === december7Notice) return noticeHashes.includes(s.hash);
    if (december7) return (december14 ? december14Reviewed : december7Reviewed).get(s.url) === s.hash;
    if (november30 && s.url === november30Notice) return [
      '5b873a4b7c3f0c3b9b0148eb3d8a3f06344ec1803b0b768182ad994834502c38',
      // The adjacent article lost its New badge on December 1.
      '9dbc633cc084c2d9827df46004120ce03598be746d56833f049a1635fb6e8889',
    ].includes(s.hash);
    if (s.url === activeDecember && november30) return s.hash === revisedDecemberHash;
    if (usesNovember11Image && s.url === november11Image) return s.hash === 'ecacb225bef98759fd26401b21752909640a9df2a115768038557f140c351ad9';
    if (november30 && [novemberNotice, november11Notice, revisedNovember, december].includes(s.url)) return false;
    return expected.get(s.url) === s.hash || (!november30 && revised && s.url === activeNotice && s.hash === currentNoticeHash)
      // November 16: only adjacent-article navigation changed; all four
      // schedule/repair images and the actual notice conditions are unchanged.
      || (november11 && s.url === activeNotice && s.hash === 'e3aa4c15fdd048bc11f8d12e21aa2871c94618442600c334af55d9f9bd4bc20d')
      // November 23: the next article's New badge was removed.
      || (november11 && s.url === activeNotice && s.hash === '6329134b96f81c3ce30ba08e1d91fd6f60de2903bf4d263f272659dd520ff929')
      || (november11 && s.url === activeNotice && s.hash === '51c1f9af210e9abf6b3dc9afc8a3e365efbbc546600585009df44505fbb2edc1')
      || (usesNovember11Image && s.url === repair && s.hash === '171b03bfe712bc77795a7c76e5cdec06e97df150fbc22d442defeba0d88a97e1');
  };
  if (urls.size !== packet.sources.length || packet.sources.some(s => !matches(s))) return null;
  if (!urls.has(revised ? activeNotice : notice)) return null;
  const repairSources = [repair, repairText, repairMap];
  const hasRepair = repairSources.every(url => urls.has(url));
  if (!hasRepair && (!(december7 || november30) || repairSources.some(url => urls.has(url)))) return null;
  // Source discovery legitimately omits October after the horizon moves into
  // November. Require every reviewed month requested, including its own image.
  const monthImages = new Map(december7 ? [['2026-12', revisedDecember], ['2027-01', december14 ? revisedJanuary : january]]
    : revised ? [['2026-11', activeNovember], ['2026-12', activeDecember]] : [['2026-10', october], ['2026-11', november]]);
  for (const [month, url] of monthImages) {
    if (packet.dates.some(date => date.startsWith(month)) && !urls.has(url)) return null;
  }
  if (![...monthImages.values()].some(url => urls.has(url))) return null;
  const rows = new Map<string, AiRow>();
  for (const date of packet.dates) {
    const month = date.slice(0, 7);
    const day = Number(date.slice(8));
    const inMonth = monthImages.has(month) && day >= 1 && day <= (month === '2026-11' ? 30 : 31);
    const closed = inMonth && ['2026-10-06', '2026-11-09', '2026-12-14', '2027-01-12'].includes(date);
    const repairing = month === '2026-11' && day >= 26 && day <= 28;
    const opening = inMonth && (!repairing || hasRepair) && (month === '2026-10'
      ? [1, 5, 8, 13, 15, 19, 22, 26, 29]
      : month === '2026-12' ? [3, 7, 10, 17, 21, 24, 28]
        : month === '2027-01' ? [4, 7, 14, 18, 21, 25, 28] : [2, 6, 12, 16, 19, 24, 26, 30]).includes(day);
    const revisedSixteen = usesNovember11Image && date === '2026-11-16';
    const source = packet.sources.find(s => s.url === monthImages.get(month));
    const conditions = inMonth ? [
      '急きょ芝生管理作業や専用利用が入る場合があります。個人利用希望者は利用前日に管理事務所へお問い合わせください。',
      ...(revisedSixteen ? ['8:30〜13:00は薬剤散布作業のため使用不可。13:00〜22:00は芝生部分を除き使用可（11/11追記）。'] : []),
      ...(opening ? ['芝生部分は利用不可。陸上トラックの利用枠です。'] : []),
      ...(repairing && hasRepair ? repairConditions : []),
    ] : [];
    rows.set(date, {
      id: `ishin-${date}`, date,
      status: closed ? 'unavailable' : opening ? repairing || revisedSixteen ? 'partially_available' : 'available' : 'unknown',
      periods: opening ? [{ start: revisedSixteen ? '13:00' : '08:30', end: revisedSixteen ? '22:00' : '17:00', scope: '補助陸上競技場トラック（芝生部分を除く）', last_entry: null }] : [],
      conditions,
      evidence: inMonth && source && (closed || opening) ? [{
        source: source.name, location: `${month}行事予定・${day}日`,
        quote_or_symbol: closed ? '清掃・点検日のため使用できません' : revisedSixteen ? '8:30〜13:00 薬剤散布作業のため使用できません／13:00〜22:00 芝生部分を除き使用できます' : '8:30〜17:00 芝生部分を除き使用できます',
      }, ...(repairing ? [{ source: packet.sources.find(s => s.url === repairText)!.name, location: '修繕工事期間と利用条件', quote_or_symbol: '令和8年11月26日〜11月28日／逆走コースは5・6・7・8レーンのみ' }] : [])] : [],
      // Dedicated event hours alone do not prove a whole-day closure. Empty
      // rows and dates outside these reviewed months also never become open.
      unknown_reason: closed || opening ? null : inMonth ? 'insufficient_information' : 'outside_published_period',
    });
  }
  return { rows, key: `reviewed-ishin-20261026-${digest(JSON.stringify(packet.sources.map(s => ({ url: s.url, hash: s.hash }))))}`, cacheHit: true, usage: null };
}
