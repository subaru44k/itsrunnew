import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createSourceFetch } from './source-fetch';
import { coverage, targets, inspect, difference, hash, readCandidate, type State } from './source-watch';
import { readPublishedRange } from './published-range.mjs';
import tracks from '../../src/data/tracks.json';
const root = join(homedir(), '.local', 'share', 'itsrun', 'source-watch');
await mkdir(root, { recursive: true, mode: 0o700 });
async function save(file: string, data: unknown) {
  const path = join(root, file);
  await writeFile(path + '.' + process.pid, JSON.stringify(data, null, 2), { mode: 0o600 });
  await rename(path + '.' + process.pid, path);
}
const baselineFile = join(root, 'reviewed.json');
const reportFile = join(root, 'report.json');
const args = process.argv.slice(2);
if (args[0] === '--pdf') {
  const report = JSON.parse(await readFile(reportFile, 'utf8'));
  if (
    args.length !== 3 ||
    report.id !== args[1] ||
    !(Date.parse(report.startedAt) <= Date.now() && Date.now() - Date.parse(report.startedAt) < 86400000)
  )
    throw Error('Select a current report');
  const index = targets.find((url) => report.observations[url]?.links.includes(args[2]));
  if (!index) throw Error('No official source');
  const result = await readCandidate(index, args[2], report.observations[index], createSourceFetch());
  await save(result.hash + '.json', result);
  console.log(result.hash, result.reading.pageCount, 'pages', result.reading.items.length, 'items');
} else if (args.length) {
  const report = JSON.parse(await readFile(reportFile, 'utf8'));
  if (
    !report.generation ||
    args.length !== 2 ||
    args[0] !== '--reviewed' ||
    args[1] !== report.id ||
    report.failures.length ||
    report.faults.length ||
    report.replaced.length ||
    !(Date.parse(report.startedAt) <= Date.now() && Date.now() - Date.parse(report.startedAt) < 86400000)
  )
    throw Error('Invalid or unresolved review');
  await save('reviewed.json', report.observations);
  console.log('Reviewed source baseline saved');
} else {
  const startedAt = new Date().toISOString();
  const baseline: State = await readFile(baselineFile, 'utf8')
    .then((text) => JSON.parse(text))
    .catch((e) => {
      if (e.code === 'ENOENT') return {};
      throw e;
    });
  const observations: State = {};
  const failures: string[] = [];
  const replaced: string[] = [];
  const request = createSourceFetch(fetch, { timeoutMs: 20000 });
  const pending = [...targets];
  async function worker() {
    for (let url = pending.shift(); url; url = pending.shift()) {
      try {
        const result = await inspect(url, request);
        observations[url] = result.entry;
        if (result.changed) {
          replaced.push(url);
          if (result.reading) await save(result.entry.hash + '.json', result.reading);
        }
      } catch {
        failures.push(url);
      }
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
  let live;
  try {
    const { manifest, datasets } = await readPublishedRange(
      'https://itsrun.info',
      tracks.map((t) => t.id),
    );
    live = { generation: manifest.generation, facilities: datasets[0].facilities.length, ...coverage(datasets) };
  } catch {
    failures.push('published-range');
  }
  const changes = difference(observations, baseline);
  const id = hash(JSON.stringify({ startedAt, observations })).slice(0, 20);
  await save('report.json', { id, startedAt, observations, changes, replaced, failures, ...live });
  console.log(
    reportFile,
    id,
    targets.length,
    'sources',
    changes.length,
    'changes',
    replaced.length,
    'replacements',
    failures.length,
    'failures',
    live?.faults.length,
    'publication faults',
  );
  if (failures.length || replaced.length || live?.faults.length) process.exitCode = 1;
}
