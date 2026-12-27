import { reviewedYoyogiCalendar, yoyogiClosureNoticeUrl } from './reviewed-yoyogi-calendar';
import { reviewedYoyogiNotices, yoyogiNoticeDigest } from './yoyogi-official';
import { reviewedNissanTable } from './reviewed-nissan';
import { assertOfficialPageAvailable } from './source-availability';
import { createHash } from 'node:crypto';
import type { AvailabilityPeriod, TrackAvailability, UnknownReason } from '../../src/model/availability';
import { expansionFallbackSources, PARSER_VERSION, sourceUrls } from './config';
import { createPdfCollector, PdfCollectorError, pdfSourceConfigs } from './pdf';
import { tracks } from '../../src/model/tracks';
import { reviewedClosureFor } from '../../src/model/reviewed-closures';
import { parseChigasakiNotice, parseNishikyogokuNotice, parseYamashiroNotice, type NoticeParseResult } from './notices';

type FetchLike = typeof fetch;
type PublicationFormat = 'structured_html' | 'calendar_html' | 'calendar_json' | 'calendar_ics' | 'weekly_notice' | 'fixed_schedule' | 'pdf' | 'reservation_system' | 'phone_only' | 'no_schedule_found';

interface CollectorContext {
  date: string;
  now: Date;
  fetchImpl: FetchLike;
}

interface RecordOptions {
  trackId: string;
  date: string;
  now: Date;
  status: TrackAvailability['status'];
  periods?: AvailabilityPeriod[];
  unknownReason?: UnknownReason | null;
  url: string;
  landingPageUrl?: string | null;
  publicationFormat: PublicationFormat;
  collector: string;
  fetchedAt?: string | null;
  publishedAt?: string | null;
  sourceHash?: string | null;
  confidence?: TrackAvailability['evidence']['confidence'];
  warnings?: string[];
  documentId?: string | null;
  parserVersion?: string;
}

const toIso = (date: Date) => date.toISOString();

export function dateParts(dateKey: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) throw new Error(`Invalid date: ${dateKey}`);
  const [, year, month, day] = match;
  const date = new Date(`${dateKey}T12:00:00+09:00`);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid date: ${dateKey}`);
  return { year: Number(year), month: Number(month), day: Number(day), date };
}

function nextDayStart(dateKey: string) {
  const date = new Date(`${dateKey}T00:00:00+09:00`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString();
}

export function makeRecord(options: RecordOptions): TrackAvailability {
  const timestamp = toIso(options.now);
  return {
    trackId: options.trackId,
    date: options.date,
    timezone: 'Asia/Tokyo',
    status: options.status,
    periods: options.periods ?? [],
    unknownReason: options.unknownReason ?? null,
    source: {
      url: options.url,
      landingPageUrl: options.landingPageUrl ?? null,
      type: 'official',
      publicationFormat: options.publicationFormat,
      publishedAt: options.publishedAt ?? null,
      documentId: options.documentId ?? null,
    },
    freshness: {
      fetchedAt: options.fetchedAt ?? null,
      parsedAt: timestamp,
      checkedAt: timestamp,
      validForDate: options.date,
      expiresAt: nextDayStart(options.date),
    },
    evidence: {
      collector: options.collector,
      parserVersion: options.parserVersion ?? PARSER_VERSION,
      sourceHash: options.sourceHash ?? null,
      confidence: options.confidence ?? 'medium',
    },
    warnings: options.warnings ?? [],
  };
}

export function unknownRecord(options: Omit<RecordOptions, 'status'> & { unknownReason: UnknownReason }) {
  return makeRecord({ ...options, status: 'unknown', periods: [] });
}

export function enforceFreshness(record: TrackAvailability, now: Date) {
  if (now.getTime() < new Date(record.freshness.expiresAt).getTime()) return record;
  return { ...record, status: 'unknown' as const, periods: [], unknownReason: 'source_stale' as const };
}

function hash(text: string) {
  return `sha256:${createHash('sha256').update(text).digest('hex')}`;
}

function stripHtml(html: string) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&times;/gi, '×')
    .replace(/&hellip;/gi, '…')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTime(text: string) {
  const match = /(\d{1,2})\s*(?:時|:)\s*(\d{2})?/.exec(text);
  if (!match) throw new Error(`Time not found: ${text}`);
  return `${match[1].padStart(2, '0')}:${match[2] ?? '00'}`;
}

function nthWeekday(date: Date) {
  return Math.floor((Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Tokyo', day: 'numeric' }).format(date)) - 1) / 7) + 1;
}

function weekday(date: Date) {
  const label = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Tokyo', weekday: 'short' }).format(date);
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(label);
}

function tokyoDateKey(date: Date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

function publicPeriod(from: string | null, to: string | null, scope: AvailabilityPeriod['scope'] = 'full_track', conditions: string[] = [], eligibility: AvailabilityPeriod['eligibility'] = 'public'): AvailabilityPeriod {
  return { from, to, status: 'available', scope, eligibility, conditions };
}

function unavailablePeriod(from: string | null, to: string | null, conditions: string[]): AvailabilityPeriod {
  return { from, to, status: 'unavailable', scope: 'full_track', eligibility: 'public', conditions };
}

async function request(url: string, fetchImpl: FetchLike, init?: RequestInit) {
  const response = await fetchImpl(url, { signal: AbortSignal.timeout(30000), ...init });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const html = await response.text();
  assertOfficialPageAvailable(html);
  return { html, sourceHash: hash(html) };
}

export function parseHikarigaoka(html: string, context: Omit<CollectorContext, 'fetchImpl' | 'now'> & { now: Date; fetchedAt?: string; sourceHash?: string }) {
  const text = stripHtml(html);
  if (!text.includes('陸上競技場') || !text.includes('８月から第二期工事') || !text.includes('８月～今年度末まで')) throw new Error('Expected closure notice not found');
  const inClosure = context.date >= '2026-08-01' && context.date <= '2027-03-31';
  if (!inClosure) return unknownRecord({ trackId: 'hikarigaoka-park-track', date: context.date, now: context.now, unknownReason: 'outside_published_period', url: sourceUrls.hikarigaoka, publicationFormat: 'structured_html', collector: 'hikarigaoka-html', fetchedAt: context.fetchedAt, sourceHash: context.sourceHash });
  return makeRecord({
    trackId: 'hikarigaoka-park-track', date: context.date, now: context.now, status: 'unavailable',
    periods: [unavailablePeriod(null, null, ['facility_renovation'])], url: sourceUrls.hikarigaoka,
    publicationFormat: 'structured_html', collector: 'hikarigaoka-html', fetchedAt: context.fetchedAt,
    publishedAt: '2026-07-23', sourceHash: context.sourceHash, confidence: 'high', warnings: ['2026年度末まで改修予定'],
  });
}

export function parseMusashino(html: string, context: Omit<CollectorContext, 'fetchImpl' | 'now'> & { now: Date; fetchedAt?: string; sourceHash?: string }) {
  const { month, day } = dateParts(context.date);
  const heading = new RegExp(`${month}月${day}日（[^）]+）の陸上競技場開放状況`);
  const start = html.search(heading);
  if (start < 0) return unknownRecord({ trackId: 'musashino-athletic-track', date: context.date, now: context.now, unknownReason: 'outside_published_period', url: sourceUrls.musashino, publicationFormat: 'structured_html', collector: 'musashino-html', fetchedAt: context.fetchedAt, sourceHash: context.sourceHash });
  const section = html.slice(start, html.indexOf('</table>', start) + 8);
  if (!section.includes('</table>')) throw new Error('Athletics table not found');
  const headers = [...section.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map(match => stripHtml(match[1]));
  const cells = [...section.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(match => stripHtml(match[1]));
  if (headers.length < 1 || headers.length !== cells.length) throw new Error('Unexpected athletics table shape');
  const periods = headers.map((header, index) => {
    const [fromText, toText] = header.split(/～|〜/);
    const value = cells[index].replace(/\s/g, '');
    const from = normalizeTime(fromText);
    const to = normalizeTime(toText);
    if (value === 'A') return publicPeriod(from, to, 'track_and_jogging_course');
    if (value === 'B') return publicPeriod(from, to, 'jogging_course_only', ['track_unavailable']);
    if (value === '貸切' || value === '×') return unavailablePeriod(from, to, ['exclusive_use']);
    return { from, to, status: 'unknown' as const, scope: 'unknown' as const, eligibility: 'public' as const, conditions: ['conditional_or_unpublished'] };
  });
  const available = periods.filter(period => period.status === 'available');
  const fullTrack = available.filter(period => period.scope !== 'jogging_course_only');
  let status: TrackAvailability['status'] = 'unknown';
  if (available.length > 0) status = fullTrack.length === periods.length ? 'available' : 'partially_available';
  else if (periods.every(period => period.status === 'unavailable')) status = 'unavailable';
  return makeRecord({
    trackId: 'musashino-athletic-track', date: context.date, now: context.now, status, periods,
    unknownReason: status === 'unknown' ? 'insufficient_information' : null, url: sourceUrls.musashino,
    publicationFormat: 'structured_html', collector: 'musashino-html', fetchedAt: context.fetchedAt,
    sourceHash: context.sourceHash, confidence: 'high', warnings: ['当日変更・天候中止の可能性あり', 'Bは外周ジョギングのみ'],
  });
}

interface TefCalendarConfig {
  trackId: string;
  url: string;
  collector: string;
  rowLabel: string;
  scope: AvailabilityPeriod['scope'];
}

function headerRange(header: string) {
  const values = [...header.matchAll(/(\d{1,2})\s*[：:]\s*(\d{2})/g)]
    .map(match => `${match[1].padStart(2, '0')}:${match[2]}`);
  if (!values.length) throw new Error(`Time not found: ${header}`);
  const from = values[0];
  const to = values[1] ?? `${String(Number(from.slice(0, 2)) + 1).padStart(2, '0')}:00`;
  return { from, to };
}

export function parseTefCalendar(html: string, context: Omit<CollectorContext, 'fetchImpl' | 'now'> & { now: Date; fetchedAt?: string; sourceHash?: string }, config: TefCalendarConfig) {
  assertOfficialPageAvailable(html);
  const { year, month, day } = dateParts(context.date);
  const expected = `${year}年${String(month).padStart(2, '0')}月${String(day).padStart(2, '0')}日`;
  if (!html.includes(`name='h_targetDate' value=${expected}`) && !html.includes(`name="h_targetDate" value="${expected}"`)) {
    return unknownRecord({ trackId: config.trackId, date: context.date, now: context.now, unknownReason: 'outside_published_period', url: config.url, publicationFormat: 'calendar_html', collector: config.collector, fetchedAt: context.fetchedAt, sourceHash: context.sourceHash });
  }
  const tables = [...html.matchAll(/<table class="opening-table[^>]*>([\s\S]*?)<\/table>/gi)].map(match => match[1]);
  const table = tables.find(value => stripHtml(value).includes(config.rowLabel));
  if (!table && context.date > tokyoDateKey(context.now)) {
    return unknownRecord({ trackId: config.trackId, date: context.date, now: context.now, unknownReason: 'schedule_not_published', url: config.url, publicationFormat: 'calendar_html', collector: config.collector, fetchedAt: context.fetchedAt, sourceHash: context.sourceHash });
  }
  if (!table) throw new Error('Opening table or target facility row not found');
  const headers = [...table.matchAll(/<th scope="col">([\s\S]*?)<\/th>/gi)].map(match => stripHtml(match[1]));
  const rows = [...table.matchAll(/<tr>([\s\S]*?)<\/tr>/gi)]
    .map(match => match[1])
    .filter(row => new RegExp(`<th scope="row">[\\s\\S]*?${config.rowLabel}`).test(row))
    .map(row => [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(cell => stripHtml(cell[1])));
  if (headers.length === 0 || rows.length !== 1 || rows[0].length !== headers.length) throw new Error('Unexpected opening table shape');
  const periods: AvailabilityPeriod[] = headers.map((header, index) => {
    const values = rows.map(row => row[index]);
    const { from, to } = headerRange(header);
    if (values.some(value => value.includes('一般開放'))) return publicPeriod(from, to, config.scope, ['official_general_opening']);
    if (values.every(value => /貸切|休館|閉館|整備|利用不可/.test(value))) return unavailablePeriod(from, to, ['explicit_official_unavailable']);
    return { from, to, status: 'unknown', scope: config.scope, eligibility: 'public', conditions: ['unrecognized_status'] };
  });
  const hasAvailable = periods.some(period => period.status === 'available');
  const status: TrackAvailability['status'] = hasAvailable
    ? periods.every(period => period.status === 'available') ? 'available' : 'partially_available'
    : periods.every(period => period.status === 'unavailable') ? 'unavailable' : 'unknown';
  return makeRecord({
    trackId: config.trackId, date: context.date, now: context.now, status, periods,
    unknownReason: status === 'unknown' ? 'insufficient_information' : null, url: config.url,
    publicationFormat: 'calendar_html', collector: config.collector, fetchedAt: context.fetchedAt,
    sourceHash: context.sourceHash, confidence: 'high', warnings: ['公式の日付指定一般開放表', '当日変更の可能性あり'],
  });
}

const tokyoGymId = 'tokyo-metropolitan-gymnasium-track';
const tokyoGymCollector = 'tokyo-gymnasium-closure-hours';
const tokyoGymHolidayNotice = 'https://www.tef.or.jp/news/post-484.html';
const tokyoGymHolidayPdf = 'https://www.tef.or.jp/news/78cfbd6984c026fb8a963f9defe51ec7_1.pdf';
const tokyoGymHolidayDigest = '10380209f99ae9ce0fac52b3d3e0d0f2198669529f24e460d5342cd918f3b2b2';
// Cabinet Office, reviewed 2026-12-24: https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html
const tokyoGymPublicHolidays = new Set([
  '2026-01-01','2026-01-12','2026-02-11','2026-02-23','2026-03-20','2026-04-29','2026-05-03','2026-05-04','2026-05-05','2026-05-06','2026-07-20','2026-08-11',
  '2026-09-21','2026-09-22','2026-09-23','2026-10-12','2026-11-03','2026-11-23',
  '2027-01-01','2027-01-11','2027-02-11','2027-02-23','2027-03-21','2027-03-22','2027-04-29',
  '2027-05-03','2027-05-04','2027-05-05','2027-07-19','2027-08-11','2027-09-20','2027-09-23','2027-10-11','2027-11-03','2027-11-23',
]);
type TokyoGymContext = Omit<CollectorContext, 'fetchImpl'> & { fetchedAt?: string; sourceHash?: string };
const tokyoGymYearEnd = (date: string) => date.slice(5) >= '12-28' || date.slice(5) <= '01-03';
function tokyoGymOptions(context: TokyoGymContext) {
  return { trackId: tokyoGymId, date: context.date, now: context.now, url: sourceUrls.tokyoGymnasium,
    publicationFormat: 'structured_html' as const, collector: tokyoGymCollector,
    fetchedAt: context.fetchedAt, sourceHash: context.sourceHash, parserVersion: '2.0.0' };
}
function tokyoGymOpen(start: string, end: string, entry: string) {
  return publicPeriod(start, end, 'full_track', [`最終入場 ${entry}`]);
}

// This is the athletics venue's published closure list and ordinary hours, not the pool lane calendar.
export function parseTokyoGymnasium(html: string, context: TokyoGymContext) {
  assertOfficialPageAvailable(html);
  const common = tokyoGymOptions(context);
  const table = /<h2>東京体育館\s*休館日<\/h2>[\s\S]*?<table class="normal-table closure-table">([\s\S]*?)<\/table>/.exec(html)?.[1];
  const hoursTable = /<h2>個人利用施設（トレーニングルーム・屋内プール・陸上競技場）利用時間<\/h2>\s*<table\b[^>]*>([\s\S]*?)<\/table>/.exec(html)?.[1];
  if (!table || !hoursTable) throw new Error('Tokyo Gymnasium athletics hours or closure table not found');
  const rows = [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(r =>
    [...r[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(c => stripHtml(c[1]).normalize('NFKC'))).filter(r => r.length);
  if (!rows.length || rows.some(r => r.length !== 4 || !/^20\d{2}$/.test(r[0]) || !/^\d{1,2}$/.test(r[1]) || !/^\d{1,2}\([日月火水木金土]\)$/.test(r[2]) || !r[3])) {
    throw new Error('Unexpected Tokyo Gymnasium closure table shape');
  }
  const entries = rows.map(([year, month, day, notice]) => ({
    date: `${year}-${month.padStart(2,'0')}-${day.split('(')[0].padStart(2,'0')}`,
    notice,
  }));
  const onDay = entries.filter(e => e.date === context.date).map(e => e.notice);
  const isTrackClosure = (note: string) => /^休館日\(([^)]+)\)$/.test(note)
    && /全館|陸上競技場/.test(note);
  if (onDay.some(isTrackClosure)) {
    return makeRecord({ ...common, status: 'unavailable', periods: [unavailablePeriod(null,null,['official_closure'])], confidence: 'high' });
  }
  // Only exclude explicitly named other facilities. A new ambiguous or ranged track notice is not evidence of opening.
  const otherOnly = (note: string) => {
    const target = /(?:休館日|休止)\(([^)]+)\)/.exec(note)?.[1];
    return !!target && target.split('・').every(x => ['メインアリーナ','サブアリーナ','会議室','トレーニングルーム','屋内プール'].includes(x));
  };
  if (onDay.some(note => !otherOnly(note)) ||
      entries.some(e => e.date <= context.date && !otherOnly(e.notice) && /^(?:～|~)|\d+\/\d+|まで/.test(e.notice))) {
    return unknownRecord({ ...common, unknownReason: 'insufficient_information', warnings: ['陸上競技場の臨時休止・利用条件を公式で確認してください'] });
  }
  // The months represented in the current closure list and reviewed holiday years bound the ordinary rule.
  if (context.date < '2026-01-01' || context.date > '2027-12-31' ||
      context.date.slice(0,7) < entries.map(e=>e.date).sort()[0].slice(0,7) ||
      context.date.slice(0,7) > entries.map(e=>e.date).sort().at(-1)!.slice(0,7)) {
    return unknownRecord({ ...common, unknownReason: 'outside_published_period' });
  }
  if (tokyoGymYearEnd(context.date)) return unknownRecord({ ...common, unknownReason: 'schedule_not_published' });
  const hours = [...hoursTable.matchAll(/<tr\b[^>]*>\s*<th>([\s\S]*?)<\/th>\s*<td>([\s\S]*?)<\/td>\s*<\/tr>/gi)];
  const byLabel = new Map(hours.map(r=>[stripHtml(r[1]),stripHtml(r[2]).normalize('NFKC')]));
  if (hours.length !== 3 || byLabel.size !== 3 || ['平日','土曜','日祝'].some(k => !byLabel.has(k))) throw new Error('Unexpected Tokyo Gymnasium hours rows');
  const day = weekday(dateParts(context.date).date);
  const label = day === 0 || tokyoGymPublicHolidays.has(context.date) ? '日祝' : day === 6 ? '土曜' : '平日';
  const match = /^(\d{1,2}:\d{2})[~〜](\d{1,2}:\d{2})\(陸上競技場は最終入場時間\s*(\d{1,2}:\d{2})\)$/.exec(byLabel.get(label)!);
  if (!match) throw new Error('Tokyo Gymnasium athletics admission time not recognized');
  const clock = (s:string) => s.padStart(5,'0');
  const [start,end,entry] = match.slice(1).map(clock);
  if (![start,end,entry].every(t=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t)) || start >= entry || entry >= end) throw new Error('Invalid Tokyo Gymnasium hours');
  return makeRecord({ ...common, status: 'available', periods: [tokyoGymOpen(start,end,entry)], confidence: 'high',
    warnings: ['公式の通常利用時間・休館日一覧に基づく予定。臨時変更の可能性あり'] });
}

export async function collectTokyoGymnasium(context: CollectorContext) {
  let result: TrackAvailability;
  try {
    const source = await request(sourceUrls.tokyoGymnasium, context.fetchImpl);
    result = parseTokyoGymnasium(source.html, { ...context, fetchedAt: toIso(context.now), sourceHash: source.sourceHash });
    if (!tokyoGymYearEnd(context.date) || result.status === 'unavailable' || result.unknownReason !== 'schedule_not_published') return result;
    // The holiday notice has a separate athletics row; only the reviewed 2026–27 document is accepted.
    if (context.date < '2026-12-28' || context.date > '2027-01-03') return result;
    if (!source.html.includes('href="/news/post-484.html"')) return { ...result, unknownReason: 'source_changed' };
    const notice = await request(tokyoGymHolidayNotice, context.fetchImpl);
    if (!notice.html.includes('href="78cfbd6984c026fb8a963f9defe51ec7_1.pdf"')) return { ...result, unknownReason: 'source_changed' };
    const pdf = await context.fetchImpl(tokyoGymHolidayPdf, { signal: AbortSignal.timeout(30000) });
    if (!pdf.ok) throw new Error(`HTTP ${pdf.status}`);
    const digest = createHash('sha256').update(new Uint8Array(await pdf.arrayBuffer())).digest('hex');
    if (digest !== tokyoGymHolidayDigest) return { ...result, unknownReason: 'source_changed' };
    const closed = context.date >= '2026-12-31' && context.date <= '2027-01-02';
    const short = context.date === '2026-12-30' || context.date === '2027-01-03';
    const periods = closed ? [unavailablePeriod(null,null,['official_closure'])] :
      [tokyoGymOpen('09:00',short?'18:00':'21:00',short?'17:00':'20:00')];
    return makeRecord({ ...tokyoGymOptions(context), url: tokyoGymHolidayPdf, landingPageUrl: tokyoGymHolidayNotice,
      fetchedAt: toIso(context.now), sourceHash: `sha256:${digest}`, publicationFormat: 'pdf', publishedAt: '2026-12-12',
      status: closed?'unavailable':'available', periods, confidence: 'high' });
  } catch(error) {
    const reason: UnknownReason = error instanceof TypeError || /HTTP|fetch|abort|network/i.test(String(error)) ? 'fetch_failed' : 'parse_failed';
    return unknownRecord({ ...tokyoGymOptions(context), unknownReason: reason, warnings: [String(error)] });
  }
}

export function parseKomazawa(html: string, context: Omit<CollectorContext, 'fetchImpl' | 'now'> & { now: Date; fetchedAt?: string; sourceHash?: string }) {
  return parseTefCalendar(html, context, { trackId: 'komazawa-olympic-park-track', url: sourceUrls.komazawa, collector: 'komazawa-tef-calendar', rowLabel: '陸上競技場', scope: 'full_track' });
}

function edogawaPeriods(from: string, to: string, cell: string): AvailabilityPeriod[] {
  if (cell === '一般利用') return [publicPeriod(from, to)];
  if (cell === '貸切利用') return [unavailablePeriod(from, to, ['exclusive_use'])];
  const value = cell.normalize('NFKC').replace(/\s+/g, '');
  const timed = /^(一般利用|貸切利用)(\d{2}:[0-5]\d)[~〜](\d{2}:[0-5]\d)(一般利用|貸切利用)(\d{2}:[0-5]\d)[~〜](\d{2}:[0-5]\d)$/.exec(value);
  if (timed) {
    const [, leftLabel, leftStart, boundary, rightLabel, rightStart, rightEnd] = timed;
    if (leftStart === from && boundary === rightStart && from < boundary && boundary < to && rightEnd === to) {
      return [
        leftLabel === '一般利用' ? publicPeriod(from, boundary) : unavailablePeriod(from, boundary, ['exclusive_use']),
        rightLabel === '一般利用' ? publicPeriod(boundary, to) : unavailablePeriod(boundary, to, ['exclusive_use']),
      ];
    }
  }
  return [{ from, to, status: 'unknown', scope: 'full_track', eligibility: 'public', conditions: ['unrecognized_status'] }];
}

export function parseEdogawaWeekly(html: string, context: Omit<CollectorContext, 'fetchImpl' | 'now'> & { now: Date; fetchedAt?: string; sourceHash?: string }) {
  const text = stripHtml(html);
  if (!text.includes('一週間の利用予定表') || !text.includes('一般利用') || !text.includes('貸切利用')) throw new Error('Expected weekly schedule anchors not found');
  const todayMatch = /本日【\s*(\d{1,2})月(\d{1,2})日（[^）]+）\s*】/.exec(text);
  if (!todayMatch) throw new Error('Published week start not found');
  const currentKey = tokyoDateKey(context.now);
  if (`${currentKey.slice(5, 7)}/${currentKey.slice(8, 10)}` !== `${todayMatch[1].padStart(2, '0')}/${todayMatch[2].padStart(2, '0')}`) {
    return unknownRecord({ trackId: 'edogawa-athletic-stadium', date: context.date, now: context.now, unknownReason: 'source_stale', url: sourceUrls.edogawa, publicationFormat: 'calendar_html', collector: 'edogawa-weekly-table', fetchedAt: context.fetchedAt, sourceHash: context.sourceHash });
  }
  const requested = dateParts(context.date).date;
  const current = dateParts(currentKey).date;
  const dayDistance = Math.round((requested.getTime() - current.getTime()) / 86400000);
  if (dayDistance < 0 || dayDistance > 6) return unknownRecord({ trackId: 'edogawa-athletic-stadium', date: context.date, now: context.now, unknownReason: 'outside_published_period', url: sourceUrls.edogawa, publicationFormat: 'calendar_html', collector: 'edogawa-weekly-table', fetchedAt: context.fetchedAt, sourceHash: context.sourceHash });
  const { month, day } = dateParts(context.date);
  const articles = [...html.matchAll(/<article\b[^>]*class="[^"]*konzatsuguid[^"]*"[\s\S]*?<\/article>/gi)].map(match => match[0]);
  const article = articles.find(value => new RegExp(`${String(month).padStart(2, '0')}\s*[／/]\s*${String(day).padStart(2, '0')}`).test(stripHtml(value)));
  if (!article) return unknownRecord({ trackId: 'edogawa-athletic-stadium', date: context.date, now: context.now, unknownReason: 'outside_published_period', url: sourceUrls.edogawa, publicationFormat: 'calendar_html', collector: 'edogawa-weekly-table', fetchedAt: context.fetchedAt, sourceHash: context.sourceHash });
  const cells = [...article.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(match => stripHtml(match[1]));
  if (cells.length !== 5) throw new Error('Unexpected weekly row shape');
  const slots = [['09:00', '13:00'], ['13:00', '17:00'], ['17:00', '21:00']] as const;
  const periods = slots.flatMap(([from, to], index) => edogawaPeriods(from, to, cells[index + 2]));
  const status: TrackAvailability['status'] = periods.every(value => value.status === 'available') ? 'available'
    : periods.every(value => value.status === 'unavailable') ? 'unavailable'
      : periods.some(value => value.status === 'available') ? 'partially_available' : 'unknown';
  return makeRecord({ trackId: 'edogawa-athletic-stadium', date: context.date, now: context.now, status, periods, unknownReason: status === 'unknown' ? 'insufficient_information' : null, url: sourceUrls.edogawa, publicationFormat: 'calendar_html', collector: 'edogawa-weekly-table', fetchedAt: context.fetchedAt, sourceHash: context.sourceHash, parserVersion: '1.1.0', confidence: 'high', warnings: ['公開範囲は当日から1週間', '大型大会等で変更される可能性あり'] });
}

export function parseYumenoshima(html: string, context: Omit<CollectorContext, 'fetchImpl' | 'now'> & { now: Date; fetchedAt?: string; sourceHash?: string }) {
  const base = { trackId: 'koto-yumenoshima-athletic-stadium', date: context.date, now: context.now,
    url: sourceUrls.yumenoshima, publicationFormat: 'calendar_html' as const, collector: 'yumenoshima-two-week-table',
    fetchedAt: context.fetchedAt, sourceHash: context.sourceHash };
  if (!stripHtml(html).includes('夢の島競技場')) throw new Error('Expected Yumenoshima facility heading');
  const tables = [...html.matchAll(/<table\b[^>]*class=["'][^"']*\bschedule-order__table\b[^"']*["'][^>]*>([\s\S]*?)<\/table>/gi)];
  if (tables.length !== 1) throw new Error('Expected one Yumenoshima schedule table');
  const rows = [...tables[0][1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)]
    .map(row => [...row[1].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi)]);
  const header = rows.shift();
  if (!header || header.length !== 4 || header.slice(1).map(cell => stripHtml(cell[2]).replace(/\s/g, '')).join('|') !== '9:00-13:00|13:00-17:00|17:00-21:00') throw new Error('Unexpected Yumenoshima time columns');
  if (rows.length < 1 || rows.length > 14) throw new Error('Unexpected Yumenoshima published range');
  const today = dateParts(tokyoDateKey(context.now));
  let previous = 0;
  const parsedRows = rows.map((cells, index) => {
    const label = cells[0] && stripHtml(cells[0][2]);
    const match = label && /^(\d{1,2})\/(\d{1,2})\s*[（(]([日月火水木金土])[）)]$/.exec(label);
    if (!match) throw new Error('Invalid Yumenoshima date label');
    const month = Number(match[1]), day = Number(match[2]);
    const candidates = [today.year - 1, today.year, today.year + 1].map(year => new Date(Date.UTC(year, month - 1, day, 3)));
    const date = index === 0
      ? candidates.sort((a, b) => Math.abs(a.getTime() - today.date.getTime()) - Math.abs(b.getTime() - today.date.getTime()))[0]
      : new Date(previous + 86400000);
    if (date.getUTCMonth() + 1 !== month || date.getUTCDate() !== day || '日月火水木金土'[date.getUTCDay()] !== match[3]) throw new Error('Inconsistent Yumenoshima date sequence');
    previous = date.getTime();
    const slots = [['09:00', '13:00'], ['13:00', '17:00'], ['17:00', '21:00']];
    const periods: AvailabilityPeriod[] = [];
    for (const cell of cells.slice(1)) {
      if (/\browspan\s*=/i.test(cell[1])) throw new Error('Unsupported Yumenoshima rowspan');
      const spanMatch = /\bcolspan\s*=\s*(?:["'](\d+)["']|(\d+))/i.exec(cell[1]);
      const span = spanMatch ? Number(spanMatch[1] ?? spanMatch[2]) : 1;
      if (span < 1 || periods.length + span > 3) throw new Error('Invalid Yumenoshima colspan');
      const value = stripHtml(cell[2]).replace(/\s/g, '');
      const yearEndClosure = span === 3 && value === '年末年始休場日';
      for (let offset = 0; offset < span; offset++) {
        const [from, to] = slots[periods.length];
        periods.push(value === '個人' ? publicPeriod(from, to)
          : yearEndClosure ? unavailablePeriod(from, to, ['年末年始休場日'])
            : /^(団体貸切[☆★]?|休場日?|×)$/.test(value) ? unavailablePeriod(from, to, [value.startsWith('団体貸切') ? 'exclusive_use' : 'explicit_official_unavailable'])
            : { from, to, status: 'unknown', scope: 'full_track', eligibility: 'public', conditions: ['unrecognized_status'] });
      }
    }
    if (periods.length !== 3) throw new Error('Incomplete Yumenoshima row');
    return { date: tokyoDateKey(date), periods };
  });
  const todayKey = tokyoDateKey(context.now);
  // The official table can switch to tomorrow's schedule before today's date rolls over.
  const tomorrowKey = tokyoDateKey(new Date(today.date.getTime() + 86_400_000));
  if (todayKey > parsedRows[parsedRows.length - 1].date || tomorrowKey < parsedRows[0].date) return unknownRecord({ ...base, unknownReason: 'source_stale' });
  const row = parsedRows.find(row => row.date === context.date);
  if (!row) return unknownRecord({ ...base, unknownReason: 'outside_published_period' });
  const status = row.periods.every(period => period.status === 'available') ? 'available'
    : row.periods.every(period => period.status === 'unavailable') ? 'unavailable'
      : row.periods.some(period => period.status === 'available') ? 'partially_available' : 'unknown';
  return makeRecord({ ...base, status, periods: row.periods, unknownReason: status === 'unknown' ? 'insufficient_information' : null,
    parserVersion: '1.1.0', confidence: 'high', warnings: ['公式の2週間予定表。予定は変更される場合があります。', '個人利用の最終入場は終了時間の1時間前まで。'] });
}

export function parseKoshigayaToday(html: string, context: Omit<CollectorContext, 'fetchImpl' | 'now'> & { now: Date; fetchedAt?: string; sourceHash?: string }) {
  const text = stripHtml(html);
  if (!text.includes('本日の使用状況') || !text.includes('陸上競技場') || !text.includes('第2競技場')) throw new Error('Expected current-status anchors not found');
  const dateMatch = /(\d{4})年(\d{1,2})月(\d{1,2})日\s*本日の使用状況/.exec(text);
  if (!dateMatch) throw new Error('Current-status date missing');
  const publishedDate = `${dateMatch[1]}-${dateMatch[2].padStart(2, '0')}-${dateMatch[3].padStart(2, '0')}`;
  if (publishedDate !== context.date) return unknownRecord({ trackId: 'koshigaya-shirakobato-track', date: context.date, now: context.now, unknownReason: 'outside_published_period', url: sourceUrls.koshigaya, publicationFormat: 'structured_html', collector: 'koshigaya-today-status', fetchedAt: context.fetchedAt, sourceHash: context.sourceHash });
  const start = text.indexOf('陸上競技場', text.indexOf('本日の使用状況'));
  const end = text.indexOf('第2競技場', start);
  const section = text.slice(start, end);
  const available = /個人利用できます。?\s*[（(]([^）)]+)[）)]/.exec(section);
  if (available) {
    const matches = [...available[1].matchAll(/(\d{1,2})時\s*[～〜~-]\s*(\d{1,2})時/g)];
    if (matches.length !== 1) throw new Error('Individual-use time range missing');
    const conditions = [
      '「競技場個人利用者カード」の提出が必要',
      '走り高跳びは、８人以上のグループでの利用条件',
      '棒高跳びの利用は、団体利用に限ります',
    ].filter(condition => section.includes(condition));
    return makeRecord({ trackId: 'koshigaya-shirakobato-track', date: context.date, now: context.now, status: 'partially_available', periods: [publicPeriod(`${matches[0][1].padStart(2, '0')}:00`, `${matches[0][2].padStart(2, '0')}:00`, 'full_track', conditions)], url: sourceUrls.koshigaya, publicationFormat: 'structured_html', collector: 'koshigaya-today-status', fetchedAt: context.fetchedAt, sourceHash: context.sourceHash, confidence: 'high', warnings: ['公式の当日更新情報', '天候による当日変更の可能性あり'] });
  }
  if (/個人利用できません|利用休止|終日貸切/.test(section)) return makeRecord({ trackId: 'koshigaya-shirakobato-track', date: context.date, now: context.now, status: 'unavailable', periods: [unavailablePeriod(null, null, ['explicit_official_unavailable'])], url: sourceUrls.koshigaya, publicationFormat: 'structured_html', collector: 'koshigaya-today-status', fetchedAt: context.fetchedAt, sourceHash: context.sourceHash, confidence: 'high' });
  return unknownRecord({ trackId: 'koshigaya-shirakobato-track', date: context.date, now: context.now, unknownReason: 'insufficient_information', url: sourceUrls.koshigaya, publicationFormat: 'structured_html', collector: 'koshigaya-today-status', fetchedAt: context.fetchedAt, sourceHash: context.sourceHash, warnings: ['陸上競技場欄に明示的な個人利用可否なし'] });
}

export type NissanTrackId = 'nissan-stadium-track' | 'nissan-field-kozukue';

const nissanTrackIds: NissanTrackId[] = ['nissan-stadium-track', 'nissan-field-kozukue'];

const nissanTrackLabels: Record<NissanTrackId, string> = {
  'nissan-stadium-track': '日産スタジアム個人利用（一般）',
  'nissan-field-kozukue': '日産フィールド小机個人利用（一般）',
};

interface NissanApplicationStart {
  year: number;
  month: number;
}

interface NissanEvent {
  month: number;
  day: number;
  from: string;
  to: string;
  explicitYear: number | null;
  hrefYear: number | null;
  hrefMonth: number | null;
  hrefDay: number | null;
  applicationStarts: NissanApplicationStart[];
}

function compactText(text: string) {
  return stripHtml(text).replace(/\s+/g, '');
}

function nissanWarnings(text: string) {
  const warnings: string[] = [];
  const sentences = [
    ...text.matchAll(/(?:完全予約制|事前(?:申込|登録)|利用\d+日前)[^。！？]*(?:[。！？]|$)/g),
    ...text.matchAll(/(?:先着|定員)[^。！？]*(?:[。！？]|$)/g),
    ...text.matchAll(/(?:急きょ[^。！？]{0,30}中止|キャンセル|中止|休止|閉鎖)[^。！？]*(?:[。！？]|$)/g),
  ].map(match => match[0].trim()).filter(Boolean);
  for (const sentence of sentences) {
    if (!warnings.includes(sentence)) warnings.push(sentence);
  }
  return warnings;
}

function nissanHrefDate(attributes: string) {
  const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(attributes)?.[1];
  if (!href) return null;
  const match = /(?:^|\/)(20\d{2})[-_]?(\d{2})[-_]?(\d{2})(?:[_?#/]|$)/.exec(href);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function nissanTime(hour: string, minute: string | undefined) {
  const hourNumber = Number(hour);
  const minuteNumber = minute == null ? 0 : Number(minute);
  if (hourNumber > 23 || minuteNumber > 59) throw new Error('Nissan event has an invalid time');
  return `${hour.padStart(2, '0')}:${String(minuteNumber).padStart(2, '0')}`;
}

function parseNissanEvent(body: string, attributes: string, label: string): NissanEvent | null {
  const text = compactText(body);
  const labelIndex = text.indexOf(label);
  if (labelIndex < 0) return null;
  const afterLabel = text.slice(labelIndex + label.length);
  const applicationMarker = afterLabel.search(/申込開始/);
  const eventText = applicationMarker >= 0 ? afterLabel.slice(0, applicationMarker) : afterLabel;

  // A link can remain in the form while its date is intentionally unpublished.
  // Such text is evidence for neither availability nor unavailability.
  if (/開催予定(?:が)?ございません|開催予定なし|調整中|空欄|未定/.test(eventText)) return null;

  const eventDateMatch = /(?:^|[^0-9年])(?:(20\d{2})年)?(\d{1,2})月(\d{1,2})日/.exec(eventText);
  const eventLike = /link_border|ns-entry|surl/i.test(attributes) || eventDateMatch != null;
  if (!eventDateMatch) {
    if (!eventLike || /予約|申込|受付|定員/.test(eventText)) return null;
    throw new Error(`Nissan event date missing for ${label}`);
  }
  const explicitYear = eventDateMatch[1] ? Number(eventDateMatch[1]) : null;
  const month = Number(eventDateMatch[2]);
  const day = Number(eventDateMatch[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) throw new Error('Nissan event has an invalid date');
  const eventTextAfterDate = eventText.slice(eventDateMatch.index + eventDateMatch[0].length);
  const timeMatch = /(\d{1,2})(?:時|:)(\d{2})?[〜～~\-−–—](\d{1,2})(?:時|:)(\d{2})?/.exec(eventTextAfterDate);
  if (!timeMatch) {
    if (/予約|申込|受付|定員|開催予定/.test(eventText)) return null;
    throw new Error(`Nissan event time missing for ${label}`);
  }
  const from = nissanTime(timeMatch[1], timeMatch[2]);
  const to = nissanTime(timeMatch[3], timeMatch[4]);
  if (from >= to) throw new Error('Nissan event time range is not increasing');

  const hrefDate = nissanHrefDate(attributes);
  const applicationStarts = [...afterLabel.matchAll(/(20\d{2})年(\d{1,2})月\d{1,2}日.{0,60}?申込開始/g)]
    .map(match => ({ year: Number(match[1]), month: Number(match[2]) }));
  return {
    month,
    day,
    from,
    to,
    explicitYear,
    hrefYear: hrefDate?.year ?? null,
    hrefMonth: hrefDate?.month ?? null,
    hrefDay: hrefDate?.day ?? null,
    applicationStarts,
  };
}

function nissanYearIsSafe(event: NissanEvent, requestedYear: number) {
  if (event.hrefYear !== null && event.hrefYear !== requestedYear) return false;
  if (event.explicitYear !== null && event.explicitYear !== requestedYear) return false;
  const priorYearApplicationAllowed = event.month <= 2
    && event.applicationStarts.length > 0
    && event.applicationStarts.every(start => start.year === requestedYear - 1 && start.month >= 11);
  const allowedApplicationYears = new Set([requestedYear, ...(priorYearApplicationAllowed ? [requestedYear - 1] : [])]);
  if (event.applicationStarts.some(start => !allowedApplicationYears.has(start.year))) return false;

  // The visible event date has no year, so do not infer a year from a bare
  // month/day. At least one explicit year-bearing source must agree.
  if (event.hrefYear === null && event.explicitYear === null
    && !event.applicationStarts.some(start => start.year === requestedYear)) return false;
  return true;
}

function nissanUnknown(
  trackId: NissanTrackId,
  context: Omit<CollectorContext, 'fetchImpl'> & { fetchedAt?: string; sourceHash?: string },
  unknownReason: UnknownReason,
  warnings: string[],
) {
  return unknownRecord({
    trackId,
    date: context.date,
    now: context.now,
    unknownReason,
    url: sourceUrls.nissan,
    publicationFormat: 'structured_html',
    collector: 'nissan-track-html',
    fetchedAt: context.fetchedAt,
    sourceHash: context.sourceHash,
    confidence: 'low',
    warnings,
  });
}

export function parseNissanTrack(
  html: string,
  context: Omit<CollectorContext, 'fetchImpl' | 'now'> & { now: Date; fetchedAt?: string; sourceHash?: string },
  trackId: NissanTrackId,
) {
  const pageText = stripHtml(html);
  if (!pageText.includes('トラック個人利用') || !pageText.includes('トラック個人利用エントリーフォーム')) {
    throw new Error('Expected Nissan track page anchors not found');
  }
  if (!pageText.includes('日産スタジアム') || !pageText.includes('日産フィールド小机')) {
    throw new Error('Expected Nissan venue anchors not found');
  }

  // Monthly tables replaced the entry links. Unknown table bytes must not
  // silently fall through to the legacy link parser and look unpublished.
  if (/トラック個人利用\s*スケジュール/.test(pageText) || /track_stadium|track_kozukue/.test(html)) {
    const reviewed = reviewedNissanTable(html, context.date, trackId);
    if (!reviewed) return nissanUnknown(trackId, context, 'source_changed', ['公式の月別予定表が変わったため、日程・利用条件の再確認が必要です。']);
    if (!reviewed.periods.length) return nissanUnknown(trackId, context, reviewed.unknownReason, reviewed.warnings);
    return makeRecord({
      trackId, date: context.date, now: context.now, status: 'partially_available',
      periods: reviewed.periods.map(([from, to]) => publicPeriod(from, to, 'full_track', ['explicit_individual_use_event'], 'public')),
      url: sourceUrls.nissan, publicationFormat: 'structured_html', collector: 'nissan-track-html',
      fetchedAt: context.fetchedAt, sourceHash: context.sourceHash,
      parserVersion: reviewed.parserVersion, confidence: 'high', warnings: reviewed.warnings,
    });
  }

  const { year, month, day } = dateParts(context.date);
  const label = nissanTrackLabels[trackId];
  const warnings = nissanWarnings(pageText);
  const events: NissanEvent[] = [];
  const anchors = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
  for (const anchor of anchors) {
    const event = parseNissanEvent(anchor[2], anchor[1], label);
    if (event) events.push(event);
  }

  const dateEvents = events.filter(event => event.month === month && event.day === day);
  const matchingEvents = dateEvents.filter(event => {
    if (event.hrefMonth !== null && (event.hrefMonth !== month || event.hrefDay !== day)) return false;
    return nissanYearIsSafe(event, year);
  });
  if (matchingEvents.length > 1) throw new Error(`Multiple Nissan events found for ${label} on ${context.date}`);
  if (matchingEvents.length === 1) {
    const event = matchingEvents[0];
    return makeRecord({
      trackId,
      date: context.date,
      now: context.now,
      status: 'partially_available',
      periods: [publicPeriod(event.from, event.to, 'full_track', ['explicit_individual_use_event'], 'public')],
      url: sourceUrls.nissan,
      publicationFormat: 'structured_html',
      collector: 'nissan-track-html',
      fetchedAt: context.fetchedAt,
      sourceHash: context.sourceHash,
      confidence: 'high',
      warnings,
    });
  }

  const hasStaleYear = dateEvents.some(event => {
    const explicitYears = [event.explicitYear, event.hrefYear, ...event.applicationStarts.map(start => start.year)]
      .filter((value): value is number => value !== null);
    return explicitYears.length > 0 && explicitYears.every(value => value !== year);
  });
  return nissanUnknown(trackId, context, hasStaleYear ? 'source_stale' : 'outside_published_period', warnings);
}

// Keep the parser discoverable under the source-oriented name used by the
// other collectors while retaining a facility-specific exported name.
export const parseNissan = parseNissanTrack;

const MACHIDA_PARSER_VERSION = '1.2.0';
const MACHIDA_COLLECTOR = 'machida-gion-eventorganiser-json';
const MACHIDA_SCHEDULE_WARNING = '※町田GIONスタジアム（町田市立陸上競技場）等の利用予定は変更する場合がございます。';
const MACHIDA_TRACK_ID = 'machida-gion-stadium';

type MachidaEventKind = 'personal' | 'dedicated' | 'break';

interface MachidaIsoDateTime {
  clock: string;
  dateKey: string;
  timestamp: number;
}

interface MachidaParsedEvent {
  allDay: boolean;
  kind: MachidaEventKind;
  start: MachidaIsoDateTime;
  end: MachidaIsoDateTime;
  from: string | null;
  to: string | null;
}

type MachidaParseContext = Omit<CollectorContext, 'fetchImpl'> & {
  fetchedAt?: string;
  sourceHash?: string;
  sourceUrl?: string;
};

function strictDateKey(dateKey: string) {
  const { year, month, day } = dateParts(dateKey);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth) throw new Error(`Invalid calendar date: ${dateKey}`);
  return dateKey;
}

function machidaMonthBounds(dateKey: string) {
  const { year, month } = dateParts(strictDateKey(dateKey));
  const startMonth = `${year}-${String(month).padStart(2, '0')}-01`;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return { start: startMonth, end: `${nextYear}-${String(nextMonth).padStart(2, '0')}-01` };
}

export function machidaGionCalendarUrl(dateKey: string) {
  const bounds = machidaMonthBounds(dateKey);
  const url = new URL(sourceUrls.machidaGion);
  url.searchParams.set('start', bounds.start);
  url.searchParams.set('end', bounds.end);
  return url.toString();
}

function parseMachidaIsoDateTime(value: unknown, field: string): MachidaIsoDateTime {
  if (typeof value !== 'string') throw new Error(`Machida event ${field} is not an ISO date`);
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?$/.exec(value);
  if (!match) throw new Error(`Machida event ${field} is not an ISO date`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? '0');
  const millisecond = Number((match[7] ?? '').padEnd(3, '0') || '0');
  if (second !== 0 || millisecond !== 0 || (match[8] && match[8] !== '+09:00')) throw new Error(`Machida event ${field} is not a minute-aligned Japan-local time`);
  if (hour > 23 || minute > 59 || second > 59) throw new Error(`Machida event ${field} has an invalid time`);
  if (match[8]) {
    const offset = /[+-](\d{2}):(\d{2})/.exec(match[8]);
    if (offset && (Number(offset[1]) > 23 || Number(offset[2]) > 59)) throw new Error(`Machida event ${field} has an invalid timezone`);
  }
  const timestamp = Date.UTC(year, month - 1, day, hour, minute, second, millisecond);
  const parsed = new Date(timestamp);
  if (Number.isNaN(timestamp) || parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    throw new Error(`Machida event ${field} has an invalid calendar date`);
  }
  return { clock: `${match[4]}:${match[5]}`, dateKey: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`, timestamp };
}

function normalizeMachidaDigits(text: string) {
  return text
    .replace(/[０-９]/g, value => String(value.charCodeAt(0) - '０'.charCodeAt(0)))
    .replace(/：/g, ':')
    .replace(/〜|～|−|–|—/g, '-');
}

function machidaClock(hour: string, minute?: string) {
  const hourNumber = Number(hour);
  const minuteNumber = minute == null ? 0 : Number(minute);
  if (hourNumber > 23 || minuteNumber > 59) throw new Error('Machida event has an invalid time range');
  return `${hour.padStart(2, '0')}:${String(minuteNumber).padStart(2, '0')}`;
}

function machidaTimeRanges(description: string) {
  const text = normalizeMachidaDigits(description);
  const clock = '(\\d{1,2})\\s*(?::|時)\\s*(\\d{2})?';
  const range = new RegExp(`${clock}\\s*(?:-|から)\\s*${clock}`, 'g');
  return [...text.matchAll(range)].map(match => {
    const from = machidaClock(match[1], match[2]);
    const to = machidaClock(match[3], match[4]);
    if (from >= to) throw new Error('Machida event time range is not increasing');
    return { from, to };
  });
}

function machidaCategories(value: unknown) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value) && value.every(category => typeof category === 'string')) return value as string[];
  return null;
}

function parseMachidaEvent(value: unknown): MachidaParsedEvent | null {
  if (typeof value !== 'object' || value === null) return null;
  const event = value as Record<string, unknown>;
  const title = event.title;
  if (typeof title !== 'string' || !['個人利用日', '専用利用日', '休場日'].includes(title)) return null;
  const categories = machidaCategories(event.category);
  if (!categories) throw new Error(`Machida event ${title} has malformed category`);
  const declaredKinds = [...new Set(categories.filter(category => ['personal', 'rikujyou', 'break'].includes(category)))];
  if (declaredKinds.length > 1) throw new Error(`Machida event ${title} has contradictory categories`);
  const categoryKinds: MachidaEventKind[] = [];
  if (title === '個人利用日' && categories.includes('personal')) categoryKinds.push('personal');
  if (title === '専用利用日' && categories.includes('rikujyou')) categoryKinds.push('dedicated');
  if (title === '休場日' && categories.includes('break')) categoryKinds.push('break');
  if (categoryKinds.length === 0) return null;
  if (categoryKinds.length !== 1) throw new Error(`Machida event ${title} has contradictory categories`);
  const kind = categoryKinds[0];
  if (typeof event.allDay !== 'boolean') throw new Error(`Machida event ${title} has no all-day flag`);
  if (typeof event.description !== 'string') throw new Error(`Machida event ${title} has no description`);
  const description = stripHtml(event.description);
  if (kind === 'personal' && !/スタジアムの個人利用が可能(?:です|となります|になります)?(?=$|[。！、,\s　])/.test(description)) {
    throw new Error('Machida personal event has no explicit stadium-use wording');
  }
  if (kind === 'dedicated' && !/スタジアムは(?:終日|下記時間\s*)?(?:専用)?専用利用日(?:となります|です)?(?=$|[。！、,\s　])/.test(description)) {
    throw new Error('Machida dedicated event has no explicit dedicated-use wording');
  }
  if (kind === 'break' && !/スタジアム(?:は)?休場日(?:となります|です)?(?=$|[。！、,\s　])/.test(description)) {
    throw new Error('Machida break event has no explicit closure wording');
  }
  const start = parseMachidaIsoDateTime(event.start, 'start');
  const end = parseMachidaIsoDateTime(event.end, 'end');
  if (end.timestamp <= start.timestamp || (event.allDay && end.dateKey <= start.dateKey)) throw new Error(`Machida event ${title} has an invalid end-exclusive range`);
  const ranges = machidaTimeRanges(description);
  if (kind === 'personal' && ranges.length !== 1) throw new Error('Machida personal event must have one explicit time range');
  if (kind !== 'personal' && ranges.length > 1) throw new Error(`Machida ${kind} event has contradictory time ranges`);
  if (event.allDay) {
    if (start.clock !== '00:00' || end.clock !== '00:00') throw new Error('Machida all-day event has non-midnight bounds');
  } else {
    // Timed entries must describe the same single-day interval in both fields.
    if (start.dateKey !== end.dateKey || ranges.length !== 1
      || ranges[0].from !== start.clock || ranges[0].to !== end.clock) {
      throw new Error('Machida timed event disagrees with its explicit time range');
    }
  }
  return { allDay: event.allDay, kind, start, end, from: ranges[0]?.from ?? null, to: ranges[0]?.to ?? null };
}

function machidaUnknown(context: MachidaParseContext, sourceUrl: string, unknownReason: UnknownReason, warnings: string[] = []) {
  return unknownRecord({
    trackId: MACHIDA_TRACK_ID,
    date: context.date,
    now: context.now,
    unknownReason,
    url: sourceUrl,
    landingPageUrl: sourceUrls.machidaCalendar,
    publicationFormat: 'calendar_json',
    collector: MACHIDA_COLLECTOR,
    parserVersion: MACHIDA_PARSER_VERSION,
    fetchedAt: context.fetchedAt,
    sourceHash: context.sourceHash,
    confidence: 'low',
    warnings: [MACHIDA_SCHEDULE_WARNING, ...warnings],
  });
}

function machidaRecord(
  context: MachidaParseContext,
  sourceUrl: string,
  status: TrackAvailability['status'],
  periods: AvailabilityPeriod[],
  warnings: string[] = [],
) {
  return makeRecord({
    trackId: MACHIDA_TRACK_ID,
    date: context.date,
    now: context.now,
    status,
    periods,
    url: sourceUrl,
    landingPageUrl: sourceUrls.machidaCalendar,
    publicationFormat: 'calendar_json',
    collector: MACHIDA_COLLECTOR,
    parserVersion: MACHIDA_PARSER_VERSION,
    fetchedAt: context.fetchedAt,
    sourceHash: context.sourceHash,
    confidence: 'high',
    warnings: [MACHIDA_SCHEDULE_WARNING, ...warnings],
  });
}

function parseMachidaPayload(payload: string | unknown) {
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload.replace(/^\uFEFF/, ''));
    } catch (error) {
      throw new Error(`Machida Event Organiser JSON is invalid: ${String(error)}`);
    }
  }
  if (!Array.isArray(payload)) throw new Error('Machida Event Organiser response is not an event array');
  return payload;
}

export function parseMachidaGion(
  payload: string | unknown,
  context: MachidaParseContext,
) {
  const sourceUrl = context.sourceUrl ?? machidaGionCalendarUrl(context.date);
  try {
    const source = new URL(sourceUrl);
    const officialEndpoint = new URL(sourceUrls.machidaGion);
    const bounds = machidaMonthBounds(context.date);
    if (source.origin !== officialEndpoint.origin
      || source.pathname !== officialEndpoint.pathname
      || source.searchParams.get('action') !== 'eventorganiser-fullcal'
      || source.searchParams.get('start') !== bounds.start
      || source.searchParams.get('end') !== bounds.end) {
      return machidaUnknown(context, sourceUrl, 'parse_failed', ['Event Organiser request range did not match the requested month.']);
    }
  } catch (error) {
    return machidaUnknown(context, sourceUrl, 'parse_failed', [String(error)]);
  }
  const requestedDate = strictDateKey(context.date);
  const requestedBounds = machidaMonthBounds(requestedDate);
  let events: unknown[];
  try {
    events = parseMachidaPayload(payload);
  } catch (error) {
    return machidaUnknown(context, sourceUrl, 'parse_failed', [String(error)]);
  }
  const parsedEvents: MachidaParsedEvent[] = [];
  try {
    for (const event of events) {
      const parsed = parseMachidaEvent(event);
      if (parsed) parsedEvents.push(parsed);
    }
  } catch (error) {
    return machidaUnknown(context, sourceUrl, 'parse_failed', [String(error)]);
  }

  const dateEvents = parsedEvents.filter(event => event.allDay
    ? event.start.dateKey <= requestedDate && requestedDate < event.end.dateKey
    : event.start.dateKey === requestedDate);
  if (dateEvents.some(event => {
    const carriesOverClosure = event.allDay && event.kind === 'break' && event.start.dateKey < requestedBounds.start;
    return !carriesOverClosure && (event.start.dateKey < requestedBounds.start || event.start.dateKey >= requestedBounds.end);
  })) {
    return machidaUnknown(context, sourceUrl, 'parse_failed', ['A relevant event started outside the requested month.']);
  }
  for (let index = 0; index < dateEvents.length; index += 1) {
    for (const other of dateEvents.slice(index + 1)) {
      if (dateEvents[index].start.timestamp < other.end.timestamp && other.start.timestamp < dateEvents[index].end.timestamp) {
        return machidaUnknown(context, sourceUrl, 'parse_failed', ['Overlapping personal, dedicated-use, or closure events were rejected.']);
      }
    }
  }
  if (dateEvents.length === 0) return machidaUnknown(context, sourceUrl, 'outside_published_period');
  const periods = dateEvents.sort((a, b) => a.start.timestamp - b.start.timestamp).map(event => {
    if (event.kind === 'personal') return publicPeriod(event.from, event.to, 'full_track', ['explicit_personal_use_event'], 'public');
    const conditions = event.kind === 'dedicated' ? ['explicit_dedicated_use_event'] : ['explicit_facility_closure'];
    return unavailablePeriod(event.from, event.to, conditions);
  });
  if (dateEvents.some(event => event.kind === 'personal')) {
    return machidaRecord(context, sourceUrl, 'partially_available', periods);
  }
  // A timed exclusive booking alone says nothing about the rest of the day.
  if (!dateEvents.some(event => event.allDay)) {
    return { ...machidaUnknown(context, sourceUrl, 'insufficient_information'), periods };
  }
  return machidaRecord(context, sourceUrl, 'unavailable', periods);
}

export const parseMachidaGionEvents = parseMachidaGion;
export const parseMachidaCalendar = parseMachidaGion;

interface FixedConfig {
  trackId: string;
  url: string;
  collector: string;
  evidence: string[];
  evaluate: (date: string, text: string, notices?: readonly string[]) => { status: TrackAvailability['status']; periods?: AvailabilityPeriod[]; unknownReason?: UnknownReason; warnings?: string[] };
}

function fullDayFixed(date: string, weekdays: number[], nth?: number[]) {
  const { date: parsed } = dateParts(date);
  const day = weekday(parsed);
  return weekdays.includes(day) && (!nth || nth.includes(nthWeekday(parsed)));
}

const fixedConfigs: FixedConfig[] = [
  {
    trackId: 'oizumi-chuo-park-track', url: sourceUrls.oizumi, collector: 'oizumi-fixed',
    evidence: ['貸切利用不可日', '定期一般公開日', '毎週水曜日'],
    evaluate: date => {
      if ((date.slice(5) >= '12-29') || (date.slice(5) <= '01-03')) return { status: 'unavailable', periods: [unavailablePeriod(null, null, ['year_end_closure'])] };
      const open = fullDayFixed(date, [3]) || fullDayFixed(date, [0], [1]) || fullDayFixed(date, [6], [3]);
      return open ? { status: 'available', periods: [publicPeriod(null, null)] } : { status: 'unknown', unknownReason: 'insufficient_information' };
    },
  },
  {
    trackId: 'akatsuka-park-track', url: sourceUrls.akatsuka, collector: 'akatsuka-fixed',
    evidence: ['貸切利用不可日', '毎週水曜日', '第1日曜日'],
    evaluate: date => {
      if ((date.slice(5) >= '12-29') || (date.slice(5) <= '01-03')) return { status: 'unavailable', periods: [unavailablePeriod(null, null, ['year_end_closure'])] };
      const open = fullDayFixed(date, [3]) || fullDayFixed(date, [0], [1]) || fullDayFixed(date, [6], [3]);
      return open ? { status: 'available', periods: [publicPeriod(null, null)] } : { status: 'unknown', unknownReason: 'insufficient_information' };
    },
  },
  {
    trackId: 'inokashira-park-track', url: sourceUrls.inokashira, collector: 'inokashira-fixed',
    evidence: ['貸切使用可能日', '毎月第２日曜日', '第４日曜日'],
    evaluate: date => {
      const { date: parsed } = dateParts(date);
      const day = weekday(parsed);
      const reservable = day === 3 || (day === 0 && [2, 4].includes(nthWeekday(parsed)));
      return reservable
        ? { status: 'unknown', unknownReason: 'insufficient_information' }
        : { status: 'available', periods: [publicPeriod(null, null)], warnings: ['公的行事・管理都合による変更の可能性あり'] };
    },
  },
  {
    trackId: 'asaka-chuo-park-track', url: sourceUrls.asaka, collector: 'asaka-fixed',
    evidence: ['個人無料開放', '祝日を除く毎週火曜日', '第2・4土曜日'],
    evaluate: date => {
      if (date < '2026-04-01' || date > '2027-03-31') return { status: 'unknown', unknownReason: 'outside_published_period' };
      if (['2026-05-05', '2026-08-11', '2026-09-22', '2026-11-03', '2027-02-23'].includes(date)) {
        return { status: 'unknown', unknownReason: 'insufficient_information', warnings: ['祝日は定期個人無料開放の対象外'] };
      }
      const { date: parsed } = dateParts(date);
      const day = weekday(parsed);
      const nth = nthWeekday(parsed);
      const common = ['市内在住・在勤・在学者限定', '大会・天候で中止の可能性あり'];
      if (day === 2) {
        const period = [1, 3, 5].includes(nth)
          ? publicPeriod('19:15', '21:00', 'full_track', common, 'local_resident_worker_student')
          : publicPeriod('17:15', '19:00', 'full_track', common, 'local_resident_worker_student');
        return { status: 'partially_available', periods: [period], warnings: common };
      }
      if (day === 6 && [2, 4].includes(nth)) return { status: 'partially_available', periods: [publicPeriod('09:00', '12:45', 'full_track', common, 'local_resident_worker_student')], warnings: common };
      return { status: 'unknown', unknownReason: 'insufficient_information' };
    },
  },
  {
    trackId: 'yoyogi-park-athletic-track', url: sourceUrls.yoyogi, collector: 'yoyogi-fixed',
    evidence: ['一般開放日', '毎週水曜日', '夜間のみ'],
    evaluate: (date, _text, notices) => {
      if (date >= '2026-07-01' && date <= '2026-11-30') return { status: 'unavailable', periods: [unavailablePeriod(null, null, ['certification_renewal_construction'])], warnings: ['工事期間は延長される可能性あり'] };
      if (date >= '2026-12-01') {
        if (!notices) return { status: 'unknown', unknownReason: 'source_changed', warnings: ['陸上競技場の利用条件・臨時告知を再確認'] };
        if (date >= '2026-12-11' && date <= '2026-12-17') {
          return { status: 'unavailable', periods: [unavailablePeriod(null, null, ['certification_renewal_construction'])], warnings: ['公認更新に伴う検査・改修のため休場'] };
        }
      }
      if ((date.slice(5) >= '12-29') || (date.slice(5) <= '01-03')) return { status: 'unavailable', periods: [unavailablePeriod(null, null, ['year_end_closure'])] };
      if (fullDayFixed(date, [3]) || fullDayFixed(date, [0], [1]) || fullDayFixed(date, [6], [3])) return { status: 'available', periods: [publicPeriod('09:00', '21:00')] };
      const { date: parsed } = dateParts(date);
      if ([2, 5, 6].includes(weekday(parsed))) return { status: 'partially_available', periods: [publicPeriod('18:00', '21:00')], warnings: ['貸切・整備・臨時変更を公式告知で確認'] };
      return { status: 'unknown', unknownReason: 'insufficient_information' };
    },
  },
  {
    trackId: 'oi-central-seaside-park-track', url: sourceUrls.oi, collector: 'oi-first-third-thursday-fixed',
    evidence: ['第一・第三木曜日が一般有料開放', '利用時間', '9:00〜17:00'],
    evaluate: date => {
      if (['12-31', '01-01'].includes(date.slice(5))) return { status: 'unavailable', periods: [unavailablePeriod(null, null, ['annual_closure'])] };
      const open = fullDayFixed(date, [4], [1, 3]);
      return open
        ? { status: 'partially_available', periods: [publicPeriod('09:00', '17:00')], warnings: ['大会等による変更は公式施設へ要確認'] }
        : { status: 'unknown', unknownReason: 'insufficient_information' };
    },
  },
  {
    trackId: 'toneri-park-athletic-track', url: sourceUrls.toneri, collector: 'toneri-fixed-general-opening',
    evidence: ['毎月第1日曜日', '毎月第3土曜日', '毎週水曜日', '午前9時～午後9時'],
    evaluate: date => {
      if ((date.slice(5) >= '12-29') || (date.slice(5) <= '01-03')) return { status: 'unavailable', periods: [unavailablePeriod(null, null, ['year_end_closure'])] };
      const open = fullDayFixed(date, [3]) || fullDayFixed(date, [0], [1]) || fullDayFixed(date, [6], [3]);
      return open
        ? { status: 'available', periods: [publicPeriod('09:00', '21:00', 'full_track', ['track_only'])], warnings: ['用具を使用する場合や当日変更は施設へ確認'] }
        : { status: 'unknown', unknownReason: 'insufficient_information', warnings: ['追加個人利用日は公式Xの最新告知を確認'] };
    },
  },
  {
    trackId: 'okudo-sports-center-track', url: sourceUrls.okudo, collector: 'okudo-mwf-fixed',
    evidence: ['利用日', '月曜日・水曜日・金曜日', '午前9時から午後9時まで'],
    evaluate: date => {
      const { date: parsed } = dateParts(date);
      const open = [1, 3, 5].includes(weekday(parsed));
      return open
        ? { status: 'available', periods: [publicPeriod('09:00', '21:00')], warnings: ['事業・大会・グラウンド不良等で利用不可の場合あり'] }
        : { status: 'unknown', unknownReason: 'insufficient_information', warnings: ['他曜日は3日前時点の貸切有無を電話確認'] };
    },
  },
  {
    trackId: 'akirudai-park-athletic-track', url: sourceUrls.akirudai, collector: 'akirudai-fixed-general-opening',
    evidence: ['一般公開日について', '毎週水曜日と第一日曜日、第三土曜日', '無料にてお使いになれます'],
    evaluate: date => {
      const open = fullDayFixed(date, [3]) || fullDayFixed(date, [0], [1]) || fullDayFixed(date, [6], [3]);
      return open
        ? { status: 'available', periods: [publicPeriod(null, null, 'full_track', ['equipment_not_allowed'])], warnings: ['用具を使用しない陸上競技練習のみ', '臨時変更は公式Xまたはサービスセンターで確認'] }
        : { status: 'unknown', unknownReason: 'insufficient_information', warnings: ['追加開放・貸切状況は公式Xまたは電話確認'] };
    },
  },
];

export async function collectFixed(config: FixedConfig, context: CollectorContext) {
  try {
    const source = await request(config.url, context.fetchImpl);
    const text = stripHtml(source.html);
    const evidenceText = config.collector === 'yoyogi-fixed' ? text.replace(/\s/g, '') : text;
    if (config.evidence.some(value => !evidenceText.includes(value))) throw new Error('Fixed schedule evidence changed');
    const notices = config.collector === 'yoyogi-fixed' ? reviewedYoyogiNotices(source.html, context.date) : undefined;
    const result = config.evaluate(context.date, text, notices);
    const record = makeRecord({
      trackId: config.trackId, date: context.date, now: context.now, status: result.status,
      periods: result.periods, unknownReason: result.unknownReason ?? null, url: config.url,
      publicationFormat: 'fixed_schedule', collector: config.collector, fetchedAt: toIso(context.now),
      sourceHash: source.sourceHash, confidence: 'medium', warnings: result.warnings,
    });
    if (!notices) return record;
    const notice = async (url:string) => yoyogiNoticeDigest((await request(url, context.fetchImpl)).html);
    // A changed closure bulletin affects regular openings too, even on a
    // Wednesday with no supplemental hours. Transport alone is not a revision.
    if (record.status==='available' || record.status==='partially_available') {
      const digest = await notice(yoyogiClosureNoticeUrl).catch(()=>null);
      if (digest!==null && !notices.includes(digest)) {
        return {...record, status:'unknown' as const, periods:[], unknownReason:'source_changed' as const};
      }
      return reviewedYoyogiCalendar(record,notices,async()=>{
        if (digest===null) throw Error('Notice unavailable');
        return digest;
      });
    }
    return reviewedYoyogiCalendar(record, notices, notice);
  } catch (error) {
    const reason: UnknownReason = error instanceof TypeError || /HTTP|fetch|abort|network/i.test(String(error)) ? 'fetch_failed' : 'source_changed';
    return unknownRecord({ trackId: config.trackId, date: context.date, now: context.now, unknownReason: reason, url: config.url, publicationFormat: 'fixed_schedule', collector: config.collector, warnings: [String(error)] });
  }
}

async function collectHtml(trackId: string, url: string, publicationFormat: 'structured_html' | 'calendar_html', collector: string, context: CollectorContext, parser: typeof parseHikarigaoka, datePost = false) {
  let sourceHash: string | undefined;
  try {
    const body = datePost
      ? new URLSearchParams({ h_targetDate: `${context.date.slice(0, 4)}年${context.date.slice(5, 7)}月${context.date.slice(8, 10)}日` })
      : undefined;
    const source = await request(url, context.fetchImpl, body ? { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body } : undefined);
    sourceHash = source.sourceHash;
    return parser(source.html, { date: context.date, now: context.now, fetchedAt: toIso(context.now), sourceHash: source.sourceHash });
  } catch (error) {
    const reason: UnknownReason = error instanceof TypeError || /HTTP|fetch|abort|network/i.test(String(error)) ? 'fetch_failed' : 'parse_failed';
    return unknownRecord({ trackId, date: context.date, now: context.now, unknownReason: reason, url, publicationFormat, collector, sourceHash, warnings: [String(error)] });
  }
}

async function collectNissan(context: CollectorContext) {
  let source: { html: string; sourceHash: string };
  try {
    source = await request(sourceUrls.nissan, context.fetchImpl);
  } catch (error) {
    const reason: UnknownReason = error instanceof TypeError || /HTTP|fetch|abort|network/i.test(String(error)) ? 'fetch_failed' : 'parse_failed';
    return nissanTrackIds.map(trackId => unknownRecord({
      trackId,
      date: context.date,
      now: context.now,
      unknownReason: reason,
      url: sourceUrls.nissan,
      publicationFormat: 'structured_html',
      collector: 'nissan-track-html',
      confidence: 'low',
      warnings: [String(error)],
    }));
  }

  return nissanTrackIds.map(trackId => {
    try {
      return parseNissanTrack(source.html, {
        date: context.date,
        now: context.now,
        fetchedAt: toIso(context.now),
        sourceHash: source.sourceHash,
      }, trackId);
    } catch (error) {
      return unknownRecord({
        trackId,
        date: context.date,
        now: context.now,
        unknownReason: 'parse_failed',
        url: sourceUrls.nissan,
        publicationFormat: 'structured_html',
        collector: 'nissan-track-html',
        fetchedAt: toIso(context.now),
        sourceHash: source.sourceHash,
        confidence: 'low',
        warnings: [String(error)],
      });
    }
  });
}

async function collectMachida(context: CollectorContext) {
  const sourceUrl = machidaGionCalendarUrl(context.date);
  try {
    const source = await request(sourceUrl, context.fetchImpl);
    return parseMachidaGion(source.html, {
      date: context.date,
      now: context.now,
      fetchedAt: toIso(context.now),
      sourceHash: source.sourceHash,
      sourceUrl,
    });
  } catch (error) {
    const reason: UnknownReason = error instanceof TypeError || /HTTP|fetch|abort|network/i.test(String(error)) ? 'fetch_failed' : 'parse_failed';
    return unknownRecord({
      trackId: MACHIDA_TRACK_ID,
      date: context.date,
      now: context.now,
      unknownReason: reason,
      url: sourceUrl,
      landingPageUrl: sourceUrls.machidaCalendar,
      publicationFormat: 'calendar_json',
      collector: MACHIDA_COLLECTOR,
      parserVersion: MACHIDA_PARSER_VERSION,
      confidence: 'low',
      warnings: [MACHIDA_SCHEDULE_WARNING, String(error)],
    });
  }
}

interface NoticeCollectorConfig {
  trackId: string;
  url: string;
  landingPageUrl: string;
  publicationFormat: 'structured_html' | 'weekly_notice';
  collector: string;
  parser: (body: string, date: string, sourceUrl: string) => NoticeParseResult;
}

const noticeCollectorConfigs: NoticeCollectorConfig[] = [
  {
    trackId: 'nishikyogoku-auxiliary-athletics-stadium',
    url: sourceUrls.nishikyogoku,
    landingPageUrl: sourceUrls.nishikyogokuLanding,
    publicationFormat: 'structured_html',
    collector: 'nishikyogoku-wordpress-monthly-notice',
    parser: parseNishikyogokuNotice,
  },
  {
    trackId: 'chigasaki-yanagishima-athletic-stadium',
    url: sourceUrls.chigasaki,
    landingPageUrl: sourceUrls.chigasakiLanding,
    publicationFormat: 'structured_html',
    collector: 'chigasaki-wordpress-monthly-notice',
    parser: parseChigasakiNotice,
  },
  {
    trackId: 'yamashiro-general-sports-park-athletics-stadium',
    url: sourceUrls.yamashiro,
    landingPageUrl: sourceUrls.yamashiro,
    publicationFormat: 'weekly_notice',
    collector: 'yamashiro-rolling-html-notice',
    parser: parseYamashiroNotice,
  },
];

async function collectNotice(config: NoticeCollectorConfig, context: CollectorContext) {
  try {
    const source = await request(config.url, context.fetchImpl);
    const parsed = config.parser(source.html, context.date, config.url);
    return makeRecord({
      trackId: config.trackId,
      date: context.date,
      now: context.now,
      status: parsed.status,
      periods: parsed.periods,
      unknownReason: parsed.unknownReason ?? null,
      url: parsed.sourceUrl,
      landingPageUrl: config.landingPageUrl,
      publicationFormat: config.publicationFormat,
      collector: config.collector,
      fetchedAt: toIso(context.now),
      publishedAt: parsed.publishedAt,
      sourceHash: source.sourceHash,
      confidence: parsed.status === 'unknown' ? 'low' : 'high',
      warnings: parsed.warnings,
    });
  } catch (error) {
    const reason: UnknownReason = error instanceof TypeError || /HTTP|fetch|abort|network/i.test(String(error)) ? 'fetch_failed' : 'parse_failed';
    return unknownRecord({
      trackId: config.trackId,
      date: context.date,
      now: context.now,
      unknownReason: reason,
      url: config.url,
      landingPageUrl: config.landingPageUrl,
      publicationFormat: config.publicationFormat,
      collector: config.collector,
      confidence: 'low',
      warnings: [error instanceof Error ? error.message : String(error)],
    });
  }
}

// The stadium has no monthly PDFs during the announced renovation. Do not infer a reopening.
export async function expoClosure(context: CollectorContext) {
  if (context.date < '2026-12-01' || context.date > '2027-03-31') return null;
  const trackId = 'expo70-commemorative-stadium';
  const url = pdfSourceConfigs.find(config => config.trackId === trackId)!.landingPageUrl;
  const collector = 'expo70-renovation';
  return collectHtml(trackId, url, 'structured_html', collector, context, (html, evidence) => {
    const articles = html.replace(/<!--[\s\S]*?-->/g, '').match(/<article class="main">[\s\S]*?<\/article>/g);
    const article = articles?.length === 1 ? articles[0].replace(/\s/g, '') : '';
    const base = { ...evidence, trackId, url, collector, publicationFormat: 'structured_html' as const };
    if (!article.includes('2026年12月から2027年3月まで休業') || hash(article) !== 'sha256:54f33f656feaa19d81d34b8e6ce7d7b1bbe58b28adf1cb3892be4dc356bf2580') {
      return unknownRecord({ ...base, unknownReason: 'source_changed', confidence: 'low' });
    }
    return makeRecord({
      ...base, status: 'unavailable', periods: [unavailablePeriod(null, null, ['facility_renovation'])],
      warnings: ['トラック・芝生の改修のため2027年3月まで休業。再開日は別途公式発表。'], confidence: 'high',
    });
  });
}

// Keep the response hash as evidence. Pin the article from the title through the
// last notice, including attachments, but exclude navigation and the feedback form.
function ichikawaArticleHash(html: string) {
  const page = html.replace(/<!--[\s\S]*?-->/g, '');
  const start = '<div id="main_header">';
  const end = '<div id="hyouka_area_box">';
  const parts = page.split(start);
  if (parts.length !== 2 || page.split(end).length !== 2 || !parts[1].includes(end)) return null;
  return hash(parts[1].split(end)[0].replace(/\s+/g, ' ').trim());
}

// The city publishes the construction restriction separately from its monthly PDFs.
export async function kohnodaiClosure(context: CollectorContext) {
  if (context.date < '2026-12-28' || context.date > '2027-03-31') return null;
  const trackId = 'ichikawa-kohnodai-athletic-stadium';
  const url = 'https://www.city.ichikawa.lg.jp/page/4184.html';
  const holiday = context.date < '2027-01-04';
  const collector = holiday ? 'kohnodai-year-end' : 'kohnodai-renovation';
  const facility = await collectHtml(trackId, url, 'structured_html', collector, context, (html, evidence) => {
    const base = { ...evidence, trackId, url, collector, publicationFormat: 'structured_html' as const };
    if (!html.includes('市川市スポーツセンター内') || !html.includes('年末年始') ||
        !html.includes('令和9年1月4日から令和9年3月末までご利用できません。') ||
        ichikawaArticleHash(html) !== 'sha256:677164fad20e3dd59674ccc0f29ca0c2a9a9ef1390af6e04203ef8f336f1ff56') {
      return unknownRecord({ ...base, unknownReason: 'source_changed', confidence: 'low' });
    }
    if (holiday) return unknownRecord({ ...base, unknownReason: 'insufficient_information', confidence: 'low' });
    return makeRecord({
      ...base, status: 'unavailable', periods: [unavailablePeriod(null, null, ['facility_renovation'])],
      warnings: ['公認継続に伴う修繕工事のため2027年1月4日から3月末まで利用不可。'], confidence: 'high',
    });
  });
  if (!holiday || facility.unknownReason !== 'insufficient_information') return facility;

  // City bulletin no. 1798, table 3: Sports Center × Dec 28–Jan 4. Jan 4 also starts construction.
  const bulletin = 'https://www.city.ichikawa.lg.jp/site/kohoichikawa/96858.html';
  return collectHtml(trackId, bulletin, 'structured_html', collector, context, (html, evidence) => {
    const base = { ...evidence, trackId, url: bulletin + '#m4', landingPageUrl: url, collector,
      publicationFormat: 'structured_html' as const };
    if (ichikawaArticleHash(html) !== 'sha256:380fb0565be4d48f9dc7f18e41c16cb2ed25aa79ae58aca922a4d034f77465c9' ||
        !stripHtml(html).includes('スポーツセンター スポーツ施設課 ● ● ● × × × × × × × × ● ●')) {
      return unknownRecord({ ...base, unknownReason: 'source_changed', confidence: 'low' });
    }
    return makeRecord({
      ...base, status: 'unavailable', periods: [unavailablePeriod(null, null, ['year_end_closure'])],
      publishedAt: '2026-12-19', warnings: ['市川市スポーツセンターの年末年始休業。'], confidence: 'high',
    });
  });
}

async function collectPdf(config: (typeof pdfSourceConfigs)[number], context: CollectorContext, collector = createPdfCollector(context.fetchImpl)) {
  try {
    if (config.trackId === 'expo70-commemorative-stadium') {
      const closure = await expoClosure(context);
      if (closure) return closure;
    }
    if (config.trackId === 'ichikawa-kohnodai-athletic-stadium') {
      const closure = await kohnodaiClosure(context);
      if (closure) return closure;
    }
    const result = await collector.collect(config, context.date, context.now);
    return makeRecord({
      trackId: config.trackId,
      date: context.date,
      now: context.now,
      status: result.status,
      periods: result.periods,
      unknownReason: result.unknownReason ?? null,
      url: result.pdfUrl,
      landingPageUrl: result.landingPageUrl,
      publicationFormat: 'pdf',
      collector: result.parser,
      parserVersion: result.parserVersion,
      fetchedAt: result.fetchedAt,
      publishedAt: result.publishedAt,
      sourceHash: result.sourceHash,
      documentId: result.documentId,
      confidence: result.confidence,
      warnings: result.warnings,
    });
  } catch (error) {
    const reason: UnknownReason = error instanceof PdfCollectorError ? error.reason : 'parse_failed';
    return unknownRecord({
      trackId: config.trackId,
      date: context.date,
      now: context.now,
      unknownReason: reason,
      url: error instanceof PdfCollectorError && error.sourceUrl ? error.sourceUrl : config.landingPageUrl,
      landingPageUrl: config.landingPageUrl,
      publicationFormat: 'pdf',
      collector: config.parser,
      parserVersion: config.parserVersion,
      confidence: 'low',
      warnings: [error instanceof Error ? error.message : String(error)],
    });
  }
}

// The dated operator notice is reviewed evidence of closure only.
export function collectReviewedClosure(trackId: string, date: string, now: Date) {
  const closure = reviewedClosureFor(trackId, date);
  if (!closure) return null;
  return enforceFreshness(makeRecord({
    trackId, date, now, status: 'unavailable',
    periods: [unavailablePeriod(null, null, ['facility_renovation'])],
    url: closure.url, publicationFormat: 'structured_html',
    publishedAt: closure.publishedAt, collector: 'reviewed-renovation-notice', confidence: 'high',
  }), now);
}

export async function collectAvailability(date: string, options: { now?: Date; fetchImpl?: FetchLike; pdfCollector?: ReturnType<typeof createPdfCollector> } = {}) {
  dateParts(date);
  const context: CollectorContext = { date, now: options.now ?? new Date(), fetchImpl: options.fetchImpl ?? fetch };
  // Official sources are intentionally fetched sequentially to avoid bursts to the same operator.
  const supported = [
    await collectHtml('koto-yumenoshima-athletic-stadium', sourceUrls.yumenoshima, 'calendar_html', 'yumenoshima-two-week-table', context, parseYumenoshima),
    await collectMachida(context),
    ...(await collectNissan(context)),
    await collectHtml('hikarigaoka-park-track', sourceUrls.hikarigaoka, 'structured_html', 'hikarigaoka-html', context, parseHikarigaoka),
    await collectHtml('musashino-athletic-track', sourceUrls.musashino, 'structured_html', 'musashino-html', context, parseMusashino),
    await collectTokyoGymnasium(context),
    await collectHtml('komazawa-olympic-park-track', sourceUrls.komazawa, 'calendar_html', 'komazawa-tef-calendar', context, parseKomazawa, true),
    await collectHtml('edogawa-athletic-stadium', sourceUrls.edogawa, 'calendar_html', 'edogawa-weekly-table', context, parseEdogawaWeekly),
    await collectHtml('koshigaya-shirakobato-track', sourceUrls.koshigaya, 'structured_html', 'koshigaya-today-status', context, parseKoshigayaToday),
  ];
  for (const config of noticeCollectorConfigs) supported.push(await collectNotice(config, context));
  for (const config of fixedConfigs) supported.push(await collectFixed(config, context));
  const pdfCollector = options.pdfCollector ?? createPdfCollector(context.fetchImpl);
  for (const config of pdfSourceConfigs) supported.push(await collectPdf(config, context, pdfCollector));
  const unsupported: TrackAvailability[] = [
    unknownRecord({ trackId: 'johoku-chuo-park-track', date, now: context.now, unknownReason: 'phone_confirmation_required', url: sourceUrls.johoku, publicationFormat: 'phone_only', collector: 'manual-confirmation' }),
    unknownRecord({ trackId: 'niiza-general-sports-park-track', date, now: context.now, unknownReason: 'reservation_system_unsupported', url: sourceUrls.niiza, publicationFormat: 'reservation_system', collector: 'unsupported-reservation-system' }),
    ...expansionFallbackSources.filter(source => source.publicationFormat !== 'pdf' && ![
      'komazawa-olympic-park-track',
      'oi-central-seaside-park-track',
      'toneri-park-athletic-track',
      'edogawa-athletic-stadium',
      'okudo-sports-center-track',
      'koshigaya-shirakobato-track',
      'akirudai-park-athletic-track',
      'nissan-stadium-track',
      'nissan-field-kozukue',
      'machida-gion-stadium',
    ].includes(source.trackId)).map(source => unknownRecord({
      trackId: source.trackId,
      date,
      now: context.now,
      unknownReason: source.unknownReason,
      url: source.url,
      publicationFormat: source.publicationFormat,
      collector: `expansion-${source.publicationFormat}-pending`,
      confidence: 'low',
      warnings: ['Availability source researched; facility-specific collector is not implemented in the dataset expansion phase.'],
    })),
  ];
  const represented = new Set([...supported, ...unsupported].map(item => item.trackId));
  const researchedButUnsupported = tracks
    .filter(track => !represented.has(track.id))
    .map(track => collectReviewedClosure(track.id, date, context.now) ?? (track.individualUse.status === 'unavailable'
      ? makeRecord({
        trackId: track.id,
        date,
        now: context.now,
        status: 'unavailable',
        periods: [unavailablePeriod(null, null, ['individual_use_unavailable'])],
        url: track.urls.individualUse ?? track.urls.official,
        publicationFormat: 'no_schedule_found',
        collector: 'static-individual-use-eligibility',
        confidence: 'high',
        warnings: ['Official static facility rules explicitly do not accept individual use.'],
      })
      : unknownRecord({
        trackId: track.id,
        date,
        now: context.now,
        unknownReason: 'web_schedule_unavailable',
        url: track.urls.schedule ?? track.urls.individualUse ?? track.urls.official,
        publicationFormat: 'no_schedule_found',
        collector: 'official-source-manual-confirmation',
        confidence: 'low',
        warnings: ['Facility identity is verified; date-specific availability is not automated yet.'],
      })));
  return [...supported, ...unsupported, ...researchedButUnsupported].sort((a, b) => a.trackId.localeCompare(b.trackId));
}

export const fixedCollectorConfigs = fixedConfigs;
