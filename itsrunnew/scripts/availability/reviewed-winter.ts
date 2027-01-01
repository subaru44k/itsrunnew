import { createHash } from 'node:crypto';
import type { AvailabilityPeriod, TrackAvailability } from '../../src/model/availability';
import { makeRecord } from './collectors';
import sources from './official-sources.json';
import { assertOfficialPageAvailable, fetchAyaseSchedule } from './source-availability';

type Key = Exclude<keyof typeof sources, 'field' | 'auxiliary'>;
type Entry = { key: Key; trackId: string; periods: AvailabilityPeriod[] };
type Schedule = Map<string, Entry[]>;
const digest = (input: string | Uint8Array) => createHash('sha256').update(input).digest('hex');
const dec = '2026-12';
const jan = '2027-01';
const dayKey = (month: string, day: number) => month + '-' + String(day).padStart(2, '0');
const yanagishimaGuide = 'https://www.ys-park.jp/user-guide/athletics/';
const important = 'https://toyokawa-sports.net/important/';

function slot(
  from: string,
  to: string,
  condition = '',
  scope: AvailabilityPeriod['scope'] = 'full_track',
): AvailabilityPeriod {
  return { from, to, scope, eligibility: 'public', status: 'available', conditions: condition ? [condition] : [] };
}
function closed(reason = '公式予定表で終日利用不可'): AvailabilityPeriod {
  return {
    from: null,
    to: null,
    scope: 'full_track',
    eligibility: 'public',
    status: 'unavailable',
    conditions: [reason],
  };
}

// Only transcribed cells. A missing day never means open or closed.
const trackOnly = 'トラックのみ。芝生を含むトラック内側は立入禁止。1人2時間160円';
export function reviewedDates() {
  const schedule: Schedule = new Map();
  function add(key: Key, month: string, days: number[], periods: AvailabilityPeriod[], trackId = sources[key].trackId) {
    for (const day of days) {
      const date = dayKey(month, day);
      const entries = [...(schedule.get(date) ?? [])];
      if (entries.some((item) => item.trackId === trackId))
        throw Error('Duplicate official schedule ' + trackId + date);
      entries.push({ key, trackId, periods });
      schedule.set(date, entries);
    }
  }
  add(
    'mitsuzawa',
    dec,
    [23],
    [
      slot(
        '13:30',
        '16:30',
        '本場トラックのみ。当日窓口受付は13:15〜15:30。天候による中止は公式HP・Instagram・Xで確認',
      ),
    ],
  );
  const mitsuzawaTrack = '本場トラックの短距離・中長距離のみ。芝生立入不可。WEB受付停止中は当日第1レストハウス2階へ';
  add('mitsuzawaJan', jan, [5, 17], [
    slot('13:30', '16:30', mitsuzawaTrack + '（受付13:15〜15:30）'),
  ]);
  add('mitsuzawaJan', jan, [27], [
    slot('17:30', '20:30', mitsuzawaTrack + '（受付17:15〜19:30）。19時以降は中学生以下の保護者等同伴が必要'),
  ]);
  const todoroki = (from: string, to: string, classDay = false) => slot(
    from,
    to,
    [
      '主競技場の個人利用',
      to === '17:00' ? '受付16:30まで' : '午前のみ利用可、13:00まで',
      classDay ? '15:30頃から室内走路の一部をかけっこ教室が使用' : '',
      '運営上の都合で変更される場合あり',
    ].filter(Boolean).join('。'),
  );
  add('todorokiJan', jan, [6, 7, 14, 19, 20, 21, 22, 26, 27, 28, 30, 31], [todoroki('09:00', '17:00')]);
  add('todorokiJan', jan, [15, 29], [todoroki('09:00', '17:00', true)]);
  add('todorokiJan', jan, [16, 17, 24], [{ ...closed('午前は個人利用枠なし'), from: '09:00', to: '13:00' }, todoroki('13:00', '17:00')]);
  add('todorokiJan', jan, [23], [todoroki('09:00', '13:00'), { ...closed('午後は陸協練習会'), from: '13:00', to: '17:00' }]);
  add('todorokiJan', jan, [1, 2, 3, 4, 5, 9, 10, 11, 13], [closed('公式予定表に個人利用枠なし')]);
  add('todorokiJan', jan, [8], [closed('リーグワン前日準備')]);
  add('todorokiJan', jan, [12, 18, 25], [closed('休場日')]);
  const kasugai = slot(
    '15:00',
    '21:00',
    '陸上のみ。当日窓口受付。投てきは砲丸のみ。走幅跳・走高跳・砲丸は雨天不可、終了20分前まで。予約状況で変更あり',
  );
  add('kasugai', '2027-02', [2, 4, 9, 16, 18, 25], [kasugai]);
  add('kasugai', '2027-02', [6, 11, 14], [{ ...kasugai, from: '09:00', to: '13:00' }]);
  add('kasugai', jan, [5, 7], [kasugai]);
  const musashino = (from: string, to: string) =>
    slot(from, to, 'A開放。変更は当日の開放状況を確認', 'track_and_jogging_course');
  add('musashinoDec', dec, [21, 28], [musashino('09:00', '17:00')]);
  add('musashinoDec', dec, [22], [musashino('13:00', '17:00')]);
  add('musashinoDec', dec, [25], [musashino('09:00', '13:00')]);
  add('musashinoDec', dec, [19, 20, 26, 27, 29, 30, 31], [closed()]);
  add('musashinoJan', jan, [4, 5, 12, 18, 22, 25, 26, 29], [musashino('09:00', '17:00')]);
  add('musashinoJan', jan, [19], [musashino('13:00', '17:00')]);
  add('musashinoJan', jan, [1, 2, 3, 8, 9, 10, 11, 15, 17, 23], [closed()]);
  const okudo = (from: string, to: string, limited = false) =>
    slot(
      from,
      to,
      (limited ? '内側2レーンとフィールド内全天候舗装部を除く。' : '') +
        '天然芝立入不可。受付20:10まで。貸切延長・大会中止・予備日等による変更は利用前に体育館へ確認',
      limited ? 'lane_subset' : 'full_track',
    );
  add('okudoDec', dec, [28, 30], [okudo('09:00', '21:00')]);
  add('okudoDec', dec, [29], [okudo('09:00', '18:00'), okudo('18:00', '21:00', true)]);
  add('okudoDec', dec, [31], [closed('休場日')]);
  add('okudoDec', jan, [1, 2, 3], [closed('休場日')]);
  add('koshigayaDec', dec, [29, 30, 31], [closed('年末休場')]);

  add('koshigayaJan', jan, [1, 2, 3], [closed('年始休場')]);
  add('koshigayaJan', jan, [6, 17, 30], [closed('競技場の占用利用日')]);
  add(
    'koshigayaJan',
    jan,
    [24],
    [slot('09:00', '17:00', '陸上練習のみ。団体と共用。中学生以下は成人の付添いが必要。当日の利用状況を確認')],
  );
  const urayasu = (from: string, to: string, note = '') =>
    slot(from, to, note + '陸上競技のみ。当日の変更は公式X（@urayasu_rikujyo）または電話で確認');
  add('urayasuDec', dec, [21, 28], [urayasu('09:00', '17:00')]);
  add('urayasuDec', dec, [23], [urayasu('09:00', '17:00', '車いす優先。'), urayasu('17:00', '21:00')]);
  add('urayasuDec', dec, [26], [urayasu('09:00', '15:00')]);
  add('urayasuDec', dec, [20, 27, 29, 30, 31], [closed()]);
  // Blank cells may switch to individual use on the preceding day.
  add('urayasuJan', jan, [1, 2, 3], [closed('年始休場')]);
  add('urayasuJan', jan, [24, 31], [closed()]);
  add('urayasuJan', jan, [4, 18], [urayasu('13:00', '17:00')]);
  add('urayasuJan', jan, [5, 15, 19], [urayasu('09:00', '13:00')]);
  add('urayasuJan', jan, [6], [urayasu('09:00', '21:00')]);
  add('urayasuJan', jan, [8], [urayasu('09:00', '13:00'), urayasu('17:00', '21:00')]);
  add('urayasuJan', jan, [9, 23], [urayasu('13:00', '15:00')]);
  add('urayasuJan', jan, [13, 27], [urayasu('09:00', '17:00', '車いす優先。'), urayasu('17:00', '21:00')]);
  add('urayasuJan', jan, [20], [urayasu('13:00', '21:00')]);
  add('urayasuJan', jan, [22], [urayasu('17:00', '21:00')]);
  add(
    'kashiwa',
    dec,
    [21],
    [slot('09:00', '17:00', '共同利用。受付は16時まで。走行・歩行のみ、用具・フィールド不可。照明なし')],
  );
  add('kashiwa', jan, [2, 3, 5, 12, 26], [closed()]);
  add('kashiwa', jan, [6, 18, 20], [
    slot('09:00', '17:00', '共同利用。受付は16時まで。走行・歩行のみ、用具・フィールド不可。照明なし'),
  ]);
  const kuma = slot('08:30', '17:00', 'メイン。当日窓口受付16時まで。砲丸・ハンマー・やり投げ不可。天候で場所変更あり');
  add('kumagayaDec', dec, [19, 21, 25, 30], [kuma]);
  add('kumagayaJan', jan, [4, 10, 14, 24, 30], [kuma]);

  // The operator explicitly designates unscheduled hours as individual athletics.
  const stadium = (end: string) =>
    slot('08:30', end, '専用延長時は利用不可。日没後は投てき以外の陸上競技のみ。最新状況を公式サイトで確認');
  add('gionDec', dec, [21, 22, 24, 28, 29, 30], [stadium('19:00')]);
  add('gionDec', dec, [23, 25], [stadium('21:00')]);
  add('gionDec', dec, [27], [closed()]);
  add('gionDec', dec, [31], [slot('08:30', '12:30', 'スタジアム。午後は大会準備')]);
  add('gionJan', jan, [2, 3, 4, 5, 7, 11, 14, 19, 21, 23, 24, 25, 26, 28], [stadium('19:00')]);
  add('gionJan', jan, [6, 8, 13, 15, 20, 22, 27, 29], [stadium('21:00')]);
  add('gionJan', jan, [16, 17, 18], [closed()]);
  const feb = '2027-02';
  add('gionFeb', feb, [1, 2, 7, 8, 11, 15, 16, 18, 22, 25], [stadium('19:00')]);
  add('gionFeb', feb, [3, 5, 10, 12, 17, 19, 24, 26], [stadium('21:00')]);
  add('gionFeb', feb, [6, 14, 20, 21, 27, 28], [closed('終日、陸上個人利用不可')]);
  const field = sources.field.trackId;
  const morning = slot('08:30', '12:30', 'フィールド。午後の投てき枠は対象外');
  const afternoon = slot('12:30', '19:00', 'フィールド。日没後は短・中・長距離のみ。日没後に閉場する場合あり。専用延長時は利用不可');
  // Only fixed running hours. Throwing and event-dependent openings are excluded.
  add('gionFeb', feb, [1, 2, 8, 9, 15, 16, 22], [morning], field);
  add('gionFeb', feb, [4], [slot('08:30', '16:30', 'フィールド。以降は専用利用')], field);
  add('gionFeb', feb, [5, 12, 19, 26], [afternoon], field);
  add('gionFeb', feb, [18, 25], [slot('12:30', '16:30', 'フィールド。午前は投てきのみ、夕方は専用利用')], field);
  add('gionFeb', feb, [23], [slot('08:30', '12:30', 'フィールド。午後は専用利用')], field);
  add('gionDec', dec, [21, 22, 28], [morning], field);
  add('gionDec', dec, [23, 24, 30, 31], [afternoon], field);
  add('gionJan', jan, [4, 5, 12, 19, 25, 26], [morning], field);
  add('gionJan', jan, [6, 7, 8, 14, 15, 21, 22, 28, 29], [afternoon], field);
  add('gionJan', jan, [18], [closed('受変電設備点検')], field);

  const running =
    'トラックのみ。市外の方は利用資格と料金を事前確認。市内在勤・在学の方は証明書持参。アンツーカーのため雨天・グラウンド不良時は利用不可の場合あり';
  add('takatsukiDec', dec, [19], [slot('13:00', '17:00', running)]);
  add('takatsukiJan', jan, [16], [slot('09:00', '17:00', running)]);
  const suita = (from: string, to: string) => slot(from, to, '1レーンは走行不可', 'lane_subset');
  const jog = slot('09:00', '11:00', '5・6レーンでジョギング・ウォーキングのみ', 'lane_subset');
  add('suitaDec', dec, [19, 20, 25, 27, 29, 30, 31], [closed()]);
  add('suitaDec', dec, [21, 28], [suita('20:00', '21:00')]);
  add('suitaDec', dec, [22], [suita('13:00', '15:00')]);
  add('suitaDec', dec, [23, 24], [jog]);
  add('suitaDec', dec, [26], [suita('11:00', '15:00')]);
  add('suitaJan', jan, [1, 2, 3, 9, 10, 11, 17, 23, 24, 31], [closed()]);
  add('suitaJan', jan, [4, 18], [suita('20:00', '21:00')]);
  add('suitaJan', jan, [5, 6, 7], [jog]);
  add('suitaJan', jan, [8], [suita('09:00', '13:00'), suita('19:00', '21:00')]);
  add('suitaJan', jan, [12, 15, 16, 19, 26, 30], [suita('11:00', '15:00')]);
  add('suitaJan', jan, [13, 14, 20, 21, 27, 28], [jog, suita('11:00', '15:00')]);
  add('suitaJan', jan, [22], [suita('09:00', '15:00'), suita('19:00', '21:00')]);
  add('suitaJan', jan, [25], [suita('11:00', '15:00'), suita('20:00', '21:00')]);
  add('suitaJan', jan, [29], [suita('09:00', '11:00')]);
  const ryuhoku = (from: string, to: string) => slot(
    from, to, '中学生以下は指導者か保護者の付添い必須。投てき不可。跳躍・水濠の条件は受付で確認',
  );
  const ryuhokuReserved = (from: string, to: string) => ({ ...closed('公式予定表で個人利用不可'), from, to });
  add('ryuhokuDec', dec, [19, 20], [closed()]);
  add('ryuhokuDec', dec, [21], [ryuhoku('09:00', '21:00')]);
  add('ryuhokuWinter', dec, [22, 24, 25, 28], [ryuhoku('09:00', '21:00')]);
  add('ryuhokuNotice', dec, [26, 27], [ryuhoku('09:00', '21:00')]);
  add('ryuhokuWinter', dec, [23, 29, 30, 31], [closed('休場日')]);
  add('ryuhokuWinter', jan, [1, 2, 3], [closed('休場日')]);
  add('ryuhokuWinter', jan, [4], [ryuhoku('09:00', '18:00'), ryuhokuReserved('18:00', '21:00')]);
  add('ryuhokuWinter', jan, [5], [ryuhoku('09:00', '21:00')]);
  for (const id of [sources.hiroshimaDec.trackId, sources.auxiliary.trackId]) {
    add('hiroshimaDec', dec, [30, 31], [closed('休場日')], id);
    add('hiroshimaJan', jan, [1, 2], [closed('休場日')], id);
  }
  // December 24 sheet, winter hours 07–18. The two grids have independent reservations.
  const hiroshima = (days: number[], hours: [number, number][], auxiliary = false) =>
    add('hiroshimaJan', jan, days, hours.length ? hours.map(([start, end]) =>
      slot(dayHour(start), dayHour(end), '冬季個人利用。変更はロビー掲示・公式サイトで確認')) : [closed()],
      auxiliary ? sources.auxiliary.trackId : sources.hiroshimaJan.trackId);
  function dayHour(hour: number) { return String(hour).padStart(2, '0') + ':00'; }
  hiroshima([3, 11], [[7, 9], [17, 18]]);
  hiroshima([4], [[7, 8], [14, 16]]);
  hiroshima([5, 6, 7, 13, 14, 19, 20, 26, 27, 28, 29], [[7, 18]]);
  hiroshima([8, 15], [[7, 13]]);
  hiroshima([9, 16, 22], []);
  hiroshima([10, 24, 30, 31], [[7, 8], [17, 18]]);
  hiroshima([12], [[7, 10], [12, 18]]);
  hiroshima([17], [[7, 9]]);
  hiroshima([18, 25], [[7, 16]]);
  hiroshima([21], [[7, 8]]);
  hiroshima([23], [[14, 18]]);
  hiroshima([3, 9, 16], [[17, 18]], true);
  hiroshima([4], [[7, 9], [13, 18]], true);
  hiroshima([5, 12, 19, 24, 26], [[12, 18]], true);
  hiroshima([6], [[7, 14], [16, 18]], true);
  hiroshima([7, 8, 13, 15, 18, 20, 21, 22, 25, 27, 28, 29], [[7, 18]], true);
  hiroshima([10], [[7, 8], [17, 18]], true);
  hiroshima([11, 31], [], true);
  add('hiroshimaJan', jan, [14], [slot('07:00', '15:00', '15〜18時は指導者帯同の投てき練習専用。他種目不可')], sources.auxiliary.trackId);
  hiroshima([17], [[7, 9]], true);
  hiroshima([23], [[13, 18]], true);
  hiroshima([30], [[7, 8], [16, 18]], true);
  const yanagishima = (from: string, to: string, shared = false) =>
    slot(from, to, '投てき不可。共同利用。' + (shared ? 'ランニングスクールと共用。' : '') + '変更は公園へ確認');
  add('yanagishimaJan', jan, [1, 2, 3, 12], [closed('公式月間表の休館日')]);
  add('yanagishimaJan', jan, [4, 5, 18, 19, 25, 26], [yanagishima('14:30', '19:00')]);
  add('yanagishimaJan', jan, [8, 15, 22], [yanagishima('14:30', '22:00', true)]);
  add('yanagishimaJan', jan, [10, 17, 24, 31], [yanagishima('19:00', '22:00')]);
  add('yanagishimaJan', jan, [29], [yanagishima('14:30', '22:00')]);
  const north = (from: string, to = '21:00') => slot(from, to, '北陸上競技場。当日の変更は管理事務所へ確認');
  add('mizuhoJan', jan, [1, 2, 3, 4, 9, 10, 16, 17, 18, 23, 31], [closed('休場・専用利用等で個人走行枠なし')]);
  add('mizuhoJan', jan, [5, 8, 11, 12, 15, 22, 25, 26], [north('09:30')]);
  add('mizuhoJan', jan, [6, 13, 20, 27], [north('09:30', '14:30'), north('19:00')]);
  add('mizuhoJan', jan, [7, 14, 21, 28], [north('09:30', '14:30')]);
  add('mizuhoJan', jan, [19], [north('12:30')]);
  add('mizuhoJan', jan, [24, 30], [north('17:00')]);
  add('mizuhoJan', jan, [29], [north('09:30', '12:30'), north('17:00')]);

  // January 23 is restricted to disabled users and carers. No general session.
  const kanaoka = (from = '17:30', to = '19:00') => slot(from, to,
    '共用券が必要。中長距離2・3、短距離4〜6、ハードル7・8レーン。1レーン不可。車いす利用時は車いす1・2、中長距離3・4、短距離5・6。' +
    'フィールドは走幅跳・三段跳・砲丸投・走高跳のみ。高校生以下の砲丸投は指導者立会い。全天候用ピン9mm以下',
    'lane_subset');
  add('kanaokaJan', jan, [8, 11, 15, 18, 20, 22, 27], [kanaoka()]);
  add('kanaokaJan', jan, [13, 29], [kanaoka(), kanaoka('19:15', '20:45')]);
  add('kanaokaJan', jan, [25], [closed('休館日')]);
  add('mizuhoDec', dec, [19], [north('13:30')]);
  add('mizuhoDec', dec, [20], [north('13:00')]);
  add('mizuhoDec', dec, [21, 26, 29, 30, 31], [closed()]);
  add('mizuhoDec', dec, [28], [north('09:30', '12:30'), north('17:00')]);
  add('mizuhoDec', dec, [25], [north('13:00')]);
  add('mizuhoDec', dec, [22, 27], [north('09:30')]);
  add('mizuhoDec', dec, [23], [north('09:30', '14:30'), north('19:00')]);
  add('mizuhoDec', dec, [24], [north('09:30', '14:30')]);
  const evening = (from = '17:00') =>
    slot(from, '21:00', '陸上・ジョギング・ウォーキング。棒高跳不可。種目別時間と最新予定は窓口へ確認');
  const priority = (from: string, to = '21:00') =>
    slot(from, to, 'やり投優先。人工芝立入禁止。長・中距離と走高跳はやり投（ジャベリックスロー含む）優先。砲丸投は専用ピットのみ');
  add('mihamaDec', dec, [22, 23], [priority('09:00')]);
  add('mihamaDec', dec, [24], [priority('13:00')]);
  add('mihamaDec', dec, [25], [priority('09:00', '13:00'), priority('15:00')]);
  add('mihamaDec', dec, [26, 27], [priority('20:00')]);
  add('mihamaClosure', dec, [28, 29, 30, 31], [closed('年末年始休業')]);
  add('mihamaJan', jan, [1, 2, 3, 4, 9, 10, 11, 12, 16, 17, 18, 23, 24, 25, 30, 31], [closed()]);
  add('mihamaJan', jan, [5, 6, 7, 8, 13, 15, 19, 20, 21, 22, 26, 27, 29], [evening()]);
  add('mihamaJan', jan, [14, 28], [evening('19:00')]);
  for (const key of ['heiwadaiDec', 'kanaoka', 'yachiyo'] as const) {
    add(key, dec, [29, 30, 31], [closed('年末年始休業')]);
    add(key, jan, [1, 2, 3], [closed('年末年始休業')]);
  }
  for (const month of [jan, '2027-02'])
    add('odawaraWinter', month, [11], [slot('09:00', '21:00', '一般利用日')]);
  add('odawaraWinter', '2027-02', [15], [slot('09:00', '12:00', '電気設備点検中。トラックのみ使用可')]);
  for (const key of ['kawagoe', 'odawara'] as const) {
    add(key, dec, [28, 29, 30, 31], [closed('年末年始休業')]);
    add(key, jan, key === 'kawagoe' ? [1, 2, 3, 4, 5] : [1, 2, 3], [closed('年末年始休業')]);
  }
  add('ono', dec, [31], [closed('年末年始休場')]);
  add('ono', jan, [1], [closed('年末年始休場')]);
  // The second image sets the individual hours. The Dec 27 group booking announcement does not apply.
  add('hattori', dec, [21, 22], [slot('13:00', '17:00', trackOnly)]);
  add('hattori', dec, [23, 24, 25, 26, 27], [closed('団体利用のため個人利用不可')]);
  add('hattori', dec, [28], [slot('09:00', '12:00', trackOnly)]);
  add('hattori', jan, [4, 5, 6], [slot('13:00', '17:00', trackOnly)]);
  add('hattori', jan, [8], [slot('09:00', '17:00', trackOnly)]);
  add('hattoriYearEnd', dec, [29, 30, 31], [closed('スポーツ施設の年末年始休業')]);
  add('hattoriYearEnd', jan, [1, 2, 3], [closed('スポーツ施設の年末年始休業')]);
  // Holiday documents supplement day-of notices/monthly tables only within the explicit dates.
  add('edogawaYearEnd', dec, [28, 29, 30, 31], [closed('年末年始休場')]);
  add('edogawaYearEnd', jan, [1, 2, 3, 4], [closed('年末年始休場')]);
  add('kobeYearEnd', dec, [29, 30, 31], [closed('年末年始休場')]);
  add('kobeYearEnd', jan, [1, 2, 3], [closed('年末年始休場')]);
  // January 1–3 are already covered by the reviewed monthly schedule.
  // The separate holiday notice explicitly closes the stadium, not the jogging course.
  add('yanagishimaYearEnd', dec, [30, 31], [closed('年末年始休場')]);
  add('setagayaYearEnd', dec, [29, 30, 31], [closed('official_closure')]);
  add('setagayaYearEnd', jan, [1, 2, 3], [closed('official_closure')]);
  // Latest linked revision: January 4 changed from 13–17 to maintenance.
  add('komazawaYearEnd', dec, [28, 29, 31], [closed('exclusive_use')]);
  add('komazawaYearEnd', dec, [30], [closed('maintenance')]);
  add('komazawaYearEnd', jan, [1], [closed('official_closure')]);
  add('komazawaYearEnd', jan, [2], [closed('exclusive_use')]);
  add('komazawaYearEnd', jan, [3], [slot('09:00', '17:00')]);
  add('komazawaYearEnd', jan, [4], [slot('13:00', '17:00')]);
  return schedule;
}

function ayaseRows(main: string) {
  const stamp = main.match(/datetime="(\d{4})\.(\d\d)\.(\d\d)"/);
  const table = main.match(/<table\b[^>]*>[\s\S]*?<\/table>/g);
  if (
    !stamp ||
    !main.includes('綾瀬市民スポーツセンター') ||
    !main.includes('陸上競技場トラック利用可能状況') ||
    table?.length !== 1 ||
    /rowspan|colspan|中止|休場|貸切|変更/.test(main)
  )
    return;
  const rows = [...table[0].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map((row) =>
    [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((cell) => cell[1].replace(/<[^>]+>/g, '').trim()),
  );
  if (rows.shift()?.join() !== '日付,曜日,7-9時,9-11時,11-13時,13-15時,15-17時,17-19時,19-21時' || rows.length !== 7)
    return;
  const dates = new Map<string, AvailabilityPeriod[]>();
  const start = new Date(stamp.slice(1).join('-') + 'T00:00:00Z');
  const label = (date: Date) => date.getUTCMonth() + 1 + '/' + date.getUTCDate();
  if (
    !main
      .normalize('NFKC')
      .replace(/\s/g, '')
      .includes(label(start) + '(' + '日月火水木金土'[start.getUTCDay()] + ')現在')
  )
    return;
  const hour = (index: number) => String(7 + index * 2).padStart(2, '0') + ':00';
  for (let offset = 1; offset <= 7; offset++) {
    const date = new Date(start.getTime() + offset * 86400000);
    const row = rows.find(([day]) => day === label(date));
    if (
      !row ||
      row[1] !== '日月火水木金土'[date.getUTCDay()] ||
      row.length !== 9 ||
      row.slice(2).some((value) => !['〇', '✕'].includes(value))
    )
      return;
    dates.set(
      date.toISOString().slice(0, 10),
      row
        .slice(2)
        .map((value, i) =>
          value === '〇'
            ? slot(hour(i), hour(i + 1), 'トラック利用')
            : { ...closed('トラック利用不可'), from: hour(i), to: hour(i + 1) },
        ),
    );
  }
  return dates;
}

async function verify(key: Key, fetchImpl: typeof fetch, now: Date) {
  const source = sources[key];
  async function get(url: string) {
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw Error('official request failed');
    return response;
  }
  async function page(url: string) {
    const html = await (await get(url)).text();
    assertOfficialPageAvailable(html);
    return html.replace(/<!--[\s\S]*?-->/g, '');
  }
  if ('landing' in source) {
    const html = await page(source.landing);
    const linked = [...html.matchAll(/<(?:a|img)\s[^>]*?\b(?:href|src)=["']([^"']+)["']/gi)].some(([, link]) => {
      try {
        return new URL(link, source.landing).href === source.url;
      } catch {
        return false;
      }
    });
    if (
      !linked ||
      (key.startsWith('kumagaya') && !html.includes('9月16日～3月14日 8時30分～17時00分（最終受付16時00分）'))
    )
      return;
  }
  if (key === 'koshigayaJan') {
    const policy = (await page('https://kouen-kyougijyou.kosi-kanri.com/guide/facility01/')).replace(/<[^>]*>|\s/g, '');
    if (
      !policy.includes('全日（9：00～17：00）') ||
      !policy.includes('個人利用：占用利用・施設の都合（設備点検や清掃等）以外で使用できます。（陸上競技のみ）')
    )
      return;
  }
  if (key === 'yanagishimaJan') {
    const policy = (await page(yanagishimaGuide)).replace(/<[^>]*>|\s/g, '');
    if (!policy.includes('陸上個人利用は陸上のトラック競技（☆）、走幅跳、走高跳に限ります。（投てき等は禁止です。）'))
      return;
  }
  if (key === 'toyokawa') {
    const index = await page(important);
    if (
      !index.toLowerCase().includes(source.url.toLowerCase()) ||
      index.match(/<p class="txt">[^<]*(?:OKAKEN|陸上競技場|アスリートフィールド)[^<]*<\/p>/gi)?.join() !==
        '<p class="txt">【重要】OKAKENアスリートフィールド休館のお知らせ</p>'
    )
      return;
  }
  const { response, url } = key === 'ayase' ? await fetchAyaseSchedule(source.url, fetchImpl, now)
    : { response: await get(source.url), url: source.url };
  if (!response.ok) throw Error('official request failed');
  if (('landing' in source && !('format' in source && source.format === 'html')) || key === 'kashiwa' || key === 'kanaoka') {
    return digest(new Uint8Array(await response.arrayBuffer())) === source.sha256 ? { hash: source.sha256 } : undefined;
  }
  const html = await response.text();
  assertOfficialPageAvailable(html);
  if (key === 'kobeYearEnd') {
    const body = html.match(/<div id='content' class='mce-content-body'>([\s\S]*?)<\/div><!-- \.mce-content-body -->/)?.[1];
    if (!body) return;
    const hash = digest(body.replace(/\s+/g, ''));
    return hash === source.sha256 ? { hash } : undefined;
  }
  if (key === 'edogawaYearEnd' || key === 'yanagishimaYearEnd') {
    // Hash the complete notice body, not navigation or unrelated WP widgets.
    const entry = html.match(/<div class="entry-content(?: post-content)?">([\s\S]*?)<\/div><!-- \.entry-content -->/)?.[1];
    if (!entry) return;
    const hash = digest(entry.replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ''));
    return hash === source.sha256 ? { hash } : undefined;
  }
  if (key === 'ryuhokuNotice' || key === 'koshigayaDec') {
    return digest(html) === source.sha256 ? { hash: source.sha256 } : undefined;
  }
  if (key === 'hattori' || 'annualClosure' in source) {
    if (key === 'hattori') {
      const section = html.split('<h3 class="wp-block-heading">陸上競技場</h3>')[1]?.split('<h3')[0];
      if (!section?.includes('href="https://www.instagram.com/hattori.sports.ws"')) return;
    }
    // Only the linked sports-class navigation label changed on December 23.
    const reviewedHtml = key === 'ono'
      ? html.replace('<a href="https://www.cityono.jp/index.php?pid=kyoshitsuyotei">スポーツ教室（令和８年度第３期日程）</a>',
        '<a href="https://www.cityono.jp/index.php?pid=kyoshitsuyotei">スポーツ教室（令和８年度第２期日程）</a>')
      : html;
    // The schedule label rotates, but the annual closure is independently stated.
    const normalized = key === 'odawara' ? reviewedHtml.replace(
      /トラック・フィールド予定表（令和[0-9]+年[0-9]+月～令和[0-9]+年[0-9]+月末）<\/a>＞＞（更新日：[0-9]{4}\.[0-9]{2}\.[0-9]{2}）/,
      'トラック・フィールド予定表（令和8年12月～令和9年1月末）</a>＞＞（更新日：2026.12.01）',
    ) : reviewedHtml;
    const text = normalized
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, '');
    const hash = digest(text);
    if (key === 'hattori' && hash === sources.hattori.janGuideHash) return { hash };
    return hash === source.sha256 ? { hash } : undefined;
  }
  const main = html.match(/<main\b[\s\S]*?<\/main>/)?.[0].replace(/\r/g, '');
  if (!main) return;
  // WordPress can change image loading priority without changing the notice.
  const reviewedMain = key === 'kawagoe'
    ? main.replace(/(<img )fetchpriority="high" (?=decoding="async")/g, '$1')
    : main;
  // The WordPress pager gains a next link when another notice is posted.
  const hash = digest(key === 'suitaExtra' ? reviewedMain.split('<ul id="pager"')[0].trimEnd() : reviewedMain);
  if (key === 'suitaExtra' && now.getTime() >= Date.parse(sources.suitaExtra.updatedAt))
    return hash === sources.suitaExtra.janHash ? { hash } : undefined;
  // The Dec 26 notice and chart add café hours only. Keep both reviewed revisions exact.
  if (key === 'hattoriYearEnd' && hash === sources.hattoriYearEnd.dec26MainHash) return { hash };
  if (key === 'ayase') {
    const rows = ayaseRows(main);
    // The 26 December bulletin explicitly extends beyond the seven dated rows.
    if (rows && hash === 'a610bc9ff15b46e97e415eac1594e575b1ef1f30a81a57e5cd11e505e1fa2bcf') {
      for (const day of ['2027-01-03', '2027-01-04'])
        rows.set(day, [{ ...closed('年末年始の休館日'), from: '07:00', to: '21:00' }]);
      rows.set('2027-01-05', [slot('07:00', '21:00', 'トラック利用')]);
    }
    // December 27 lists both January 5 and 6 as full track days after the closure.
    if (rows && hash === 'df052b069cb6a55d7032e5e0c78ef978e937315e6a42530008dde12fc10681c2') {
      rows.set('2027-01-04', [{ ...closed('年末年始の休館日'), from: '07:00', to: '21:00' }]);
      for (const day of ['2027-01-05', '2027-01-06'])
        rows.set(day, [slot('07:00', '21:00', 'トラック利用')]);
    }
    return rows ? { hash, rows, url } : undefined;
  }
  return hash === source.sha256 ? { hash } : undefined;
}

export async function winterRecords(dates: string[], now: Date, fetchImpl: typeof fetch) {
  const schedule = reviewedDates();
  const checks = new Map<Key, Awaited<ReturnType<typeof verify>> | null>();
  const records: TrackAvailability[] = [];
  for (const date of dates) {
    const entries = [...(schedule.get(date) ?? [])];
    entries.push({ key: 'ayase', trackId: sources.ayase.trackId, periods: [] });
    if (date >= '2026-10-13' && date <= '2027-03-31')
      entries.push({
        key: 'toyokawa',
        trackId: sources.toyokawa.trackId,
        periods: [closed('第3種公認工事のため休館。短縮の可能性あり')],
      });
    for (const { key, trackId, periods } of entries) {
      if (key === 'hattori' && now.getTime() < Date.parse('2026-12-17T04:15:55Z')) continue;
      if (!checks.has(key)) checks.set(key, await verify(key, fetchImpl, now).catch(() => null));
      let result = checks.get(key);
      const januaryNotice = now.getTime() >= Date.parse(sources.suitaExtra.updatedAt);
      const januaryExtra = januaryNotice && key === 'suitaJan' && ['2027-01-04', '2027-01-05', '2027-01-06'].includes(date);
      const decemberExtra = !januaryNotice && key === 'suitaDec' && ['2026-12-27', '2026-12-28'].includes(date) &&
        now.getTime() >= Date.parse('2026-12-22T08:48:41Z');
      const extra = januaryExtra || decemberExtra;
      const monthly = result;
      if (extra && result) {
        if (!checks.has('suitaExtra')) checks.set('suitaExtra', await verify('suitaExtra', fetchImpl, now).catch(() => null));
        const notice = checks.get('suitaExtra');
        result = notice ? { hash: digest(result.hash + notice.hash), url: sources.suitaExtra.url } : notice;
      }
      const source = sources[key];
      let slots = result ? (result.rows?.get(date) ?? periods) : [];
      if (extra && result) {
        const sunday = date === '2026-12-27';
        const addition = (from: string, to: string) => slot(from, to,
          '1レーンは走行不可。雨天時は用具貸出なし', 'lane_subset');
        if (sunday) slots = [addition('13:00', '15:00')];
        else if (date === '2027-01-05') slots = [...slots, addition('19:00', '21:00')];
        else if (date === '2027-01-06') slots = [...slots, addition('11:00', '13:00'), addition('15:00', '17:00')];
        else slots = [addition('15:00', '17:00'), ...slots];
      }
      const hattoriAddition = key === 'hattori' && date === '2026-12-27' &&
        now.getTime() >= Date.parse('2026-12-24T05:17:31Z');
      if (hattoriAddition && result) slots = [slot('13:00', '17:00', trackOnly)];
      const januaryWeek = key === 'hattori' && date >= '2027-01-04';
      if (januaryWeek && now.getTime() < Date.parse(sources.hattori.jan4Supplement.checkedAt)) continue;
      const supplement = januaryWeek && now.getTime() >= Date.parse(sources.hattori.jan4Recheck.checkedAt)
        ? sources.hattori.jan4Recheck
        : januaryWeek ? sources.hattori.jan4Supplement
        : hattoriAddition ? sources.hattori.dec27Supplement
        : date === '2026-12-28' && now.getTime() >= Date.parse(sources.hattori.dec28CheckedAt)
          ? { ...sources.hattori.supplement, checkedAt: sources.hattori.dec28CheckedAt }
          : sources.hattori.supplement;
      const open = slots.filter((period) => period.status === 'available');
      const record = makeRecord({
        trackId,
        date,
        now,
        periods: slots,
        url: result?.url ?? source.url,
        landingPageUrl: extra && result ? source.url : 'landing' in source ? source.landing : null,
        publicationFormat: extra && result ? 'structured_html' : source.url.endsWith('.pdf') || key === 'kashiwa' ? 'pdf' : 'structured_html',
        publishedAt: (januaryExtra || key === 'okudoDec' || key === 'mizuhoDec' || key === 'koshigayaJan') && result ? '2026-12-28'
          : (key === 'hiroshimaDec' || key === 'hiroshimaJan') && result ? '2026-12-27'
          : (key === 'ryuhokuNotice' || key === 'koshigayaDec') && result ? '2026-12-26'
          : key === 'odawaraWinter' && result ? '2026-12-27'
          : key === 'kobeYearEnd' && result ? '2026-12-18'
          : key === 'edogawaYearEnd' && result ? '2026-12-24'
          : key === 'yanagishimaYearEnd' && result ? '2026-12-04'
          : key === 'setagayaYearEnd' && result ? '2026-12-04'
          : (key === 'hattoriYearEnd' || key === 'kashiwa') && result ? '2026-12-24'
          : key === 'gionFeb' && result ? '2027-01-01'
          : (key === 'gionDec' || key === 'gionJan') && result ? '2026-12-23' : extra && result ? '2026-12-22' : key === 'yanagishimaJan' ? '2026-12-14' : key === 'todorokiJan' ? '2026-12-20' : undefined,
        collector: 'official-schedule-' + key,
        sourceHash: result?.hash,
        fetchedAt: result === null ? null : key === 'hattori'
          ? supplement.checkedAt : now.toISOString(),
        confidence: slots.length ? 'high' : 'low',
        status: !slots.length
          ? 'unknown'
          : !open.length
            ? 'unavailable'
            : open.length !== slots.length || open.some((period) => period.scope === 'lane_subset')
              ? 'partially_available'
              : 'available',
        unknownReason: slots.length
          ? null
          : result === null
            ? 'fetch_failed'
            : !result
              ? 'source_changed'
              : 'outside_published_period',
      });
      if (extra && monthly && result && date !== '2026-12-27') {
        record.regular = { ...record, periods, source:{...record.source,url:source.url,publicationFormat:'pdf',
          landingPageUrl:'landing' in source ? source.landing : null,publishedAt:null}, evidence:{...record.evidence,sourceHash:monthly.hash} };
      }
      if ((extra || hattoriAddition) && result) record.temporaryOpening = true;
      if (key === 'hattori' && slots.length) record.source.supplement = supplement;
      records.push(record);
    }
  }
  return records;
}

export function applyWinter(record: TrackAvailability, replacement: TrackAvailability | undefined, today: string) {
  if (!replacement) return record;
  // A separate holiday bulletin may override the regular calendar. If its
  // scope becomes uncertain, retain a confirmed closure, never reopen by default.
  if (replacement.evidence.collector.endsWith('YearEnd')) {
    if (record.status === 'unavailable' && replacement.status !== 'unavailable') return record;
    if (replacement.status === 'unknown') return replacement;
    // The Jan 4 PDF conflicts with maintenance in both sessions of the dated calendar.
    if (record.trackId === sources.komazawaYearEnd.trackId && record.date === '2027-01-04' &&
        replacement.status === 'available') return record;
    if (replacement.status !== 'unavailable' && record.status !== 'unknown') return record;
    return replacement;
  }

  if (
    record.trackId === sources.yanagishimaJan.trackId &&
    (record.status !== 'unknown' || record.unknownReason !== 'outside_published_period' || record.source.publishedAt)
  )
    return record;
  // During the holiday the daily page may still show Dec 28 or already show Jan 4.
  const dailyFirst = [sources.musashinoDec.trackId, sources.koshigayaDec.trackId].includes(record.trackId);
  if (dailyFirst && record.date === today && record.status === 'unknown' &&
      today >= '2026-12-29' && today <= '2027-01-03' &&
      record.unknownReason === 'outside_published_period' && replacement.status === 'unavailable')
    return replacement;
  if (
    dailyFirst &&
    (record.date <= today || record.unknownReason !== 'outside_published_period')
  )
    return record;
  return replacement;
}
