import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { readComparisonBaseline } from './published-range.mjs';

const known = row => row.status !== 'unknown';
const usable = row => row.status === 'available' || row.status === 'partially_available';
const oda = 'yoyogi-park-athletic-track';
const major = (lost, total) => lost > 0 && (lost === total || (lost >= 3 && lost * 2 >= total));

export function findDrops(previous, candidate, tracks) {
  const before = new Map(previous.flatMap(day => day.facilities.map(row => [row.trackId + '/' + day.date, row])));
  const pairs = new Map(tracks.map(track => [track.id, []]));
  for (const day of candidate) for (const row of day.facilities) {
    const old = before.get(row.trackId + '/' + day.date);
    if (old) pairs.get(row.trackId).push({ old, row });
  }
  const events = [];
  for (const { id, name } of tracks) {
    const overlap = pairs.get(id);
    const judged = overlap.filter(({ old }) => known(old));
    const open = judged.filter(({ old }) => usable(old));
    const unknown = judged.filter(({ row }) => !known(row));
    const noLongerOpen = open.filter(({ row }) => !usable(row));
    // Oda can lose its supplemental daytime hours while keeping a regular evening opening.
    const lostSupplement = id === oda ? open.filter(({ old, row }) =>
      old.source?.supplement && !row.source?.supplement && row.status !== 'unavailable' &&
      old.periods.some(slot => slot.status === 'available' && !row.periods.some(next =>
        next.status === 'available' && next.from && next.to && next.from <= slot.from && next.to >= slot.to))) : [];
    if (!major(unknown.length, judged.length) && !major(noLongerOpen.length, open.length) && !lostSupplement.length) continue;
    const affected = [...new Set([...unknown, ...noLongerOpen, ...lostSupplement])];
    events.push({
      trackId: id, name: name.ja, knownBefore: judged.length, lostKnown: unknown.length,
      usableBefore: open.length, lostUsable: noLongerOpen.length, lostSupplement: lostSupplement.length,
      review: unknown.length || lostSupplement.length ? '判定・時間枠の消失を要調査' : '利用不可への変更。公式の休場情報を確認',
      dates: affected.map(({ old, row }) => ({
        date: row.date, from: old.status, to: row.status, reason: row.unknownReason,
        sameSource: Boolean(old.evidence?.sourceHash && old.evidence.sourceHash === row.evidence?.sourceHash),
      })),
    });
  }
  return events;
}

export function assertSafeRestore(live, candidate) {
  const current = new Map(live.flatMap(day=>day.facilities.map(r=>[r.trackId+'/'+r.date,r])));
  for(const day of candidate) for(const r of day.facilities) {
    if(!usable(r)) continue;
    const old=current.get(r.trackId+'/'+r.date);
    if(!old || !usable(old) || old.reviewOverrides!==r.reviewOverrides ||
       JSON.stringify(old.periods)!==JSON.stringify(r.periods) ||
       JSON.stringify(old.source)!==JSON.stringify(r.source) ||
       old.evidence.sourceHash!==r.evidence.sourceHash ||
       (old.confirmation && (!r.confirmation || Date.parse(r.confirmation.until)>Date.parse(old.confirmation.until))))
      throw Error('Rollback could restore a superseded opening. Collect current master instead.');
  }
}

export function describeDrop(event) {
  const reasons = [...new Set(event.dates.map(d => d.reason).filter(Boolean))];
  return [
    event.name + '　' + event.review,
    '前回判定済み' + event.knownBefore + '日中、要確認へ' + event.lostKnown + '日。前回利用可・一部可' +
      event.usableBefore + '日中、不可または要確認へ' + event.lostUsable + '日。' +
      (event.lostSupplement ? '織田の補足枠消失' + event.lostSupplement + '日。' : ''),
    '対象日 ' + event.dates.map(d => d.date).join('、'),
    'https://itsrun.info/tracks/' + event.trackId,
    ...(reasons.length ? ['要確認理由 ' + reasons.join(', ')] : []),
  ].join('\n');
}

// Stop only a same-day code regression with unchanged source evidence. Never carry
// yesterday's expired generation forward, or block new restrictions on changed sources.
export function shouldHold(previous, candidate, events) {
  return previous.startDate === candidate.startDate && Boolean(previous.sourceCommit && candidate.sourceCommit) &&
    previous.sourceCommit !== candidate.sourceCommit && events.some(event =>
      event.lostKnown >= 3 && event.lostKnown === event.knownBefore &&
      event.dates.every(day => day.sameSource && ['parse_failed', 'extraction_failed', 'source_changed', 'insufficient_information'].includes(day.reason)));
}

async function compare(dir) {
  const load = async path => JSON.parse(await readFile(new URL('../../src/data/' + path, import.meta.url), 'utf8'));
  const tracks = await load('tracks.json');
  const manifest = await load('availability/manifest.json');
  const datasets = await Promise.all(manifest.dates.map(date => load('availability/' + date + '.json')));
  const previous = await readComparisonBaseline(process.env.PRODUCTION_URL).catch(async () => {
    console.warn('Could not verify the public comparison baseline. Retrying once.');
    await delay(3000);
    return readComparisonBaseline(process.env.PRODUCTION_URL);
  });
  if (!manifest.dates.some(date => previous.manifest.dates.includes(date))) throw new Error('No overlapping dates');
  // Recheck the publication pointer after collection. Do not race a withdrawal.
  if (!process.env.ROLLBACK_GENERATION && datasets.some(day=>day.facilities.some(row=>
    row.confirmation?.failure && row.confirmation.attemptedAt===manifest.generatedAt &&
    row.confirmation.parent!==previous.manifest.generation))) throw Error('Confirmation parent changed');
  if (process.env.ROLLBACK_GENERATION) assertSafeRestore(previous.datasets,datasets);
  const events = findDrops(previous.datasets, datasets, tracks);
  const hold = !process.env.ROLLBACK_GENERATION && shouldHold(previous.manifest, manifest, events);
  const report = { hold: Boolean(hold), previous: previous.manifest.generation, candidate: manifest.generation, events };
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'report.json'), JSON.stringify(report, null, 2));
  await appendFile(process.env.GITHUB_STEP_SUMMARY, ['### 利用予定の公開前比較', report.previous + ' → ' + report.candidate,
    events.length ? events.map(describeDrop).join('\n\n') : '大幅な減少なし', ''].join('\n\n'));
  await appendFile(process.env.GITHUB_OUTPUT, 'count=' + events.length + '\n');
  if (hold) throw new Error('All known days lost on unchanged sources following a collector change. Review before publication.');
}

async function notify(dir) {
  if (process.env.COMPARE_RESULT === 'failure' && !process.env.DROP_COUNT) {
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'events.json'), JSON.stringify([{ kind: 'comparison_failed' }]));
    await writeFile(join(dir, 'notification.txt'), '公開前の利用予定の比較に失敗し、公開を停止しました。\n' + process.env.RUN_URL);
    return;
  }
  const { previous, candidate, events } = JSON.parse(await readFile(join(dir, 'report.json'), 'utf8'));
  const result = process.env.VERIFY_RESULT === 'success' ? '公開・照合済み' :
    process.env.PUBLISH_RESULT === 'skipped' ? '公開前に停止' : '公開結果の確認が必要';
  const body = ['利用予定の大幅な減少を検出（' + result + '）', previous + ' → ' + candidate,
    ...events.map(describeDrop), process.env.RUN_URL].join('\n\n');
  await writeFile(join(dir, 'notification.txt'), body);
  await writeFile(join(dir, 'events.json'), JSON.stringify(events));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , action, dir] = process.argv;
  if (action === 'compare') await compare(dir);
  else if (action === 'notify') await notify(dir);
  else throw new Error('Expected compare or notify');
}
