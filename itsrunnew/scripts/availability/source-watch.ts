// Independent discovery. The scan itself never follows discovered links or publishes data.
import { createHash } from 'node:crypto';
import { htmlText, links, images, officialFetch } from './ai-source-utils';
import { assertOfficialPageAvailable, fetchAyaseSchedule } from './source-availability';
import { sourceUrls } from './config';
import { aiFacilities } from './ai-sources';
import { personalCalendarFacilities } from './additional';
import { pdfSourceConfigs, extractPdf } from './pdf';
import { reviewedDates } from './reviewed-winter';
import { indexes } from './schedule-indexes';
import sources from './official-sources.json';
import social from './reviewed-x-posts.json';
import type { AvailabilityDataset } from '../../src/model/availability';
import { addDateDays } from './range';

export const hash = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex');
export type Observation = { hash: string; links: string[]; kind: string };
export type State = Record<string, Observation>;
const keywords =
  /個人|開放|競技場|陸上|トラック|共同利用|共用|利用予定|予定表|利用状況|利用時間|休[場館園]|閉鎖|中止|整備|[0-9０-９]+月|\.pdf$/i;
export function inspectPage(html: string, url: string): Observation {
  assertOfficialPageAvailable(html);
  const body = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  const lines = htmlText(body)
    .normalize('NFKC')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  const refs = new Set<string>();
  for (const item of [...links(body, url), ...images(body, url)]) {
    const u = new URL(item.url);
    if (
      u.origin !== new URL(url).origin ||
      u.protocol !== 'https:' ||
      u.username ||
      u.password ||
      !keywords.test(item.label + u.pathname)
    )
      continue;
    if (u.search && !/^\?(?:no|id|p|page|pid)=\d+$/.test(u.search)) continue;
    refs.add(u.origin + u.pathname + u.search);
  }
  if (!lines.length && !refs.size) throw Error('Empty page');
  const ordered = [...refs].sort();
  return { kind: 'page', hash: hash(JSON.stringify([lines, ordered])), links: ordered };
}
export function difference(current: State, baseline: State) {
  return Object.entries(current).flatMap(([url, entry]) => {
    const old = baseline[url];
    const added = entry.links.filter((x) => !old?.links.includes(x));
    const removed = old?.links.filter((x) => !entry.links.includes(x)) ?? [];
    if (old?.hash === entry.hash && !added.length && !removed.length) return [];
    return [{ url, kind: entry.kind, first: !old, added, removed }];
  });
}
export const targets = [
  ...new Set(
    [
      ...indexes,
      ...Object.entries(sourceUrls)
        .filter(([k]) => !['niiza', 'johoku', 'machidaGion', 'nishikyogoku', 'chigasaki'].includes(k))
        .map(([, u]) => u),
      ...aiFacilities.map((f) => f.landing),
      ...personalCalendarFacilities.map((f) => f.landing),
      ...pdfSourceConfigs.map((f) => f.landingPageUrl),
      ...Object.values(social).flatMap((f) => (Array.isArray(f) ? f.map((post) => post.guide) : [f.guide])),
      ...Object.values(sources).flatMap((f) => ('url' in f && !('archived' in f && f.archived) ? [f.url] : [])),
    ].map((url) => url.split('#')[0]),
  ),
].sort();
export async function inspect(url: string, request: typeof fetch) {
  const r = url === sources.ayase.url
    ? (await fetchAyaseSchedule(url, request, new Date())).response
    : await request(url);
  if (!r.ok) throw Error('Request failed');
  const bytes = new Uint8Array(await r.arrayBuffer());
  if (!bytes.length || bytes.length > 20000000) throw Error('Invalid document');
  const pdf = Buffer.from(bytes.subarray(0, 5)).toString() === '%PDF-';
  const image = (bytes[0] === 255 && bytes[1] === 216) || (bytes[0] === 137 && bytes[1] === 80);
  const document = Object.entries(sources).find(([, s]) => 'url' in s && s.url === url);
  if (document) {
    const [key, source] = document;
    const expectsHtml = 'format' in source && source.format === 'html';
    const expectsDocument = !expectsHtml && ('landing' in source || ['kanaoka', 'kashiwa'].includes(key));
    if ((expectsHtml && (pdf || image)) || (expectsDocument && !pdf && !image))
      throw Error('Unexpected document type');
  }
  if (pdf || image) {
    const digest = hash(bytes);
    const changed = document && 'sha256' in document[1] && document[1].sha256 !== digest;
    const reading = changed && pdf ? await extractPdf(bytes) : undefined;
    return { entry: { kind: pdf ? 'pdf' : 'image', hash: digest, links: [] }, changed, reading };
  }
  const html = new TextDecoder(
    /shift[_-]?jis|windows-31j/i.test(
      (r.headers.get('content-type') ?? '') + Buffer.from(bytes.subarray(0, 1000)).toString(),
    )
      ? 'shift_jis'
      : 'utf-8',
  ).decode(bytes);
  if (!/<(?:body|main|html)\b/i.test(html)) throw Error('Expected HTML');
  return { entry: inspectPage(html, url) };
}
// Last confirmed cell is a prompt to check the next issue, not a closure or an outage.
export function coverage(datasets: AvailabilityDataset[]) {
  const today = datasets[0].date;
  const horizon = addDateDays(today, 10);
  const last = new Map<string, string>();
  for (const [date, rows] of reviewedDates())
    for (const row of rows) if (date > (last.get(row.trackId) ?? '')) last.set(row.trackId, date);
  const review = [...last]
    .filter(([, end]) => end <= horizon)
    .map(([trackId, end]) => ({ trackId, lastReviewedCell: end }));
  const faults = datasets.flatMap((d) =>
    d.facilities
      .filter(
        (r) =>
          r.supplementFailure || r.confirmation?.failure || r.status === 'unknown' &&
          [
            'fetch_failed',
            'parse_failed',
            'source_changed',
            'extraction_failed',
            'invalid_content_type',
            'source_stale',
          ].includes(r.unknownReason ?? ''),
      )
      .map((r) => ({ trackId: r.trackId, date: d.date, reason: r.supplementFailure ?? r.confirmation?.failure ?? r.unknownReason })),
  );
  return { review, faults };
}

// Only explicitly selected public PDFs from this inspection are eligible for local transcription.
export async function readCandidate(index: string, candidate: string, observation: Observation, request: typeof fetch) {
  const url = new URL(candidate);
  if (
    !targets.includes(index) ||
    !observation.links.includes(candidate) ||
    url.origin !== new URL(index).origin ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.hash ||
    !(/\.pdf$/i.test(url.pathname) || /\/file\.jsp\?id=\d+$/.test(url.href))
  )
    throw Error('Unlisted candidate');
  const result = await officialFetch(candidate, [url.hostname], request);
  if (!result.data.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw Error('Expected PDF');
  return { hash: hash(result.data), candidate, reading: await extractPdf(new Uint8Array(result.data)) };
}
