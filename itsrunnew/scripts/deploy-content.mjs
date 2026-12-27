#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { execFile, execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';

export function ownsKey(scope, key) {
  if (!['all', 'app', 'data'].includes(scope)) throw new Error(`Invalid deployment scope: ${scope}`);
  return !key.startsWith('.itsrun-deploy/') && (scope === 'all' || (scope === 'data' ? key.startsWith('availability/') : !key.startsWith('availability/')));
}
const scope = process.env.ITSRUN_DEPLOY_SCOPE ?? 'all';
ownsKey(scope, 'index.html');
const stateKey = scope === 'all' ? '.itsrun-deploy/manifest-v1.json' : `.itsrun-deploy/${scope}-v2.json`;
const dist = resolve('dist');
const immutable = key => key.startsWith('assets/') || key.startsWith('availability/generations/');

function aws(...args) {
  return execFileSync('aws', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function filesIn(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesIn(path) : entry.isFile() ? [path] : [];
  });
}

export function buildManifest(directory = dist) {
  return Object.fromEntries(filesIn(directory).map(file => [
    relative(directory, file).split('/').join('/'),
    createHash('sha256').update(readFileSync(file)).digest('hex'),
  ]).sort(([a], [b]) => a.localeCompare(b)));
}

export function invalidationPaths(keys, includeCourseSlash = true) {
  const paths = new Set();
  const availabilityKeys = keys.filter(key => key.startsWith('availability/'));
  if (availabilityKeys.length > 1) paths.add('/availability/*');
  for (const key of keys) {
    if (key.startsWith('availability/') && availabilityKeys.length > 1) continue;
    if (key === 'index.html') {
      paths.add('/');
    } else if (key.endsWith('/index.html')) {
      const route = `/${key.slice(0, -'/index.html'.length)}`;
      if (route === '/en') paths.add('/en/');
      else {
        paths.add(route);
        if (/^\/(en\/)?tracks\/[a-z0-9-]+$/.test(route) ||
            (includeCourseSlash && /^\/(en\/)?courses\/[a-z0-9-]+$/.test(route))) paths.add(`${route}/`);
      }
    }
    paths.add(`/${key}`);
  }
  return [...paths].sort();
}

export function planDeployment(previous, current, legacy = false) {
  const changed = Object.keys(current).filter(key => current[key] !== previous[key]).sort();
  for (const key of changed) {
    if (key.startsWith('availability/generations/') && key in previous) throw new Error(`Immutable availability URL changed: ${key}`);
  }
  // Keep immutable assets and data generations for already-open pages and rollback.
  const removed = Object.keys(previous).filter(key => !(key in current) && !immutable(key)).sort();
  // A new content-hashed asset has a fresh URL; only a reused key could be cached.
  const invalidateChanged = changed.filter(key => !immutable(key) || key in previous);
  let affected = [...invalidateChanged, ...removed];
  const grouped = [];
  const keys = [...new Set([...Object.keys(previous), ...Object.keys(current)])];
  // Check the union so old and deleted shells participate. A broader wildcard
  // must not sweep unrelated files, or overlap an already grouped namespace.
  const rules = [
    ['tracks/', /^tracks\/[a-z0-9-]+\/index\.html$/, 11],
    ['en/tracks/', /^en\/tracks\/[a-z0-9-]+\/index\.html$/, 11],
  ];
  if (!legacy) {
    rules.unshift(['en/', /^en\/(?:[a-z0-9-]+\/)*index\.html$/, 2]);
    for (const prefix of ['courses/', 'en/courses/']) {
      rules.push([prefix, /^(?:en\/)?courses\/[a-z0-9-]+\/index\.html$/, 2]);
    }
  }
  for (const [prefix, pattern, minimum] of rules) {
    const members = keys.filter(key => key.startsWith(prefix) && (!legacy || pattern.test(key)));
    if (members.length >= minimum && members.every(key => pattern.test(key) && affected.includes(key))) {
      affected = affected.filter(key => !pattern.test(key) || !key.startsWith(prefix));
      grouped.push('/' + prefix + '*');
    }
  }
  return { changed, removed, paths: [...new Set([...invalidationPaths(affected, !legacy), ...grouped])].sort() };
}

export function deferFacilityDatePaths(plan, dateOnly) {
  if (!dateOnly) return { ...plan, deferredPaths: [] };
  return {
    ...plan,
    // The daily availability files keep their normal freshness behavior.
    paths: plan.paths.filter(path => path.startsWith('/availability/')),
    deferredPaths: plan.paths.filter(path => !path.startsWith('/availability/')),
  };
}

function previousManifest(bucket, temporaryDirectory) {
  const path = join(temporaryDirectory, 'previous.json');
  try {
    aws('s3api', 'get-object', '--bucket', bucket, '--key', stateKey, path, '--output', 'json');
  } catch (error) {
    const message = String(error.stderr ?? '');
    if (!/NoSuchKey|Not Found|\(404\)/.test(message)) throw error;
    if (scope !== 'all') {
      try {
        aws('s3api', 'get-object', '--bucket', bucket, '--key', '.itsrun-deploy/manifest-v1.json', path, '--output', 'json');
        const legacy = JSON.parse(readFileSync(path, 'utf8'));
        if (legacy.version !== 1 || !legacy.files || typeof legacy.files !== 'object' || Array.isArray(legacy.files)) throw new Error('Invalid legacy deployment manifest');
        return { files: Object.fromEntries(Object.entries(legacy.files).filter(([key]) => ownsKey(scope, key))), migrated: true };
      } catch (legacyError) {
        if (!/NoSuchKey|Not Found|\(404\)/.test(String(legacyError.stderr ?? ''))) throw legacyError;
      }
    }
    // One-time migration: compare the existing objects by bytes, avoiding a full invalidation.
    const snapshot = join(temporaryDirectory, 'snapshot');
    mkdirSync(snapshot);
    aws('s3', 'sync', `s3://${bucket}`, snapshot,
      '--exclude', '.itsrun-deploy/*', '--only-show-errors');
    return { files: Object.fromEntries(Object.entries(buildManifest(snapshot)).filter(([key]) => ownsKey(scope, key))), migrated: true };
  }
  const data = JSON.parse(readFileSync(path, 'utf8'));
  if (data.version !== 1 || typeof data.files !== 'object' || !data.files || Array.isArray(data.files)) {
    throw new Error('Invalid deployment manifest; refusing to deploy.');
  }
  return { files: Object.fromEntries(Object.entries(data.files).filter(([key]) => ownsKey(scope, key))), migrated: false };
}

function cacheControl(key) {
  if (key === 'index.html' || key === 'service-worker.js') return 'no-cache';
  if (key === 'availability/manifest.json') return 'no-store';
  if (immutable(key)) return 'public,max-age=31536000,immutable';
  return 'public,max-age=300';
}

async function uploadFiles(bucket, keys, temporaryDirectory) {
  const groups = new Map();
  for (const key of keys) {
    const contentType = key === 'service-worker.js' ? 'application/javascript' : key === 'index.html' ? 'text/html' : '';
    const group = `${cacheControl(key)}|${contentType}`;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(key);
  }
  // One CLI transfer manager per metadata group, instead of starting Python/AWS
  // once per object. cp always uploads each SHA-selected file, including rollback
  // bytes whose timestamps might be older than the current S3 object.
  const results = await Promise.allSettled([...groups].map(async ([metadata, files], index) => {
    const directory = join(temporaryDirectory, `upload-${index}`);
    rmSync(directory, { recursive: true, force: true });
    for (const key of files) {
      const target = join(directory, key);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(dist, key), target);
    }
    const [cache, contentType] = metadata.split('|');
    const args = ['s3', 'cp', directory, `s3://${bucket}/`, '--recursive', '--cache-control', cache, '--only-show-errors'];
    if (contentType) args.push('--content-type', contentType);
    // Increase parallelism only for the immutable generation on the OIDC
    // runner. Never write a shared AWS profile or change the publication order.
    let env = process.env;
    if (scope === 'data' && process.env.ITSRUN_ODA_FAST === 'true' &&
        process.env.GITHUB_ACTIONS === 'true' && !process.env.AWS_PROFILE &&
        !process.env.AWS_CONFIG_FILE && files.length > 32 && files.every(immutable)) {
      const config = join(temporaryDirectory, 'transfer-' + index);
      writeFileSync(config, '[default]\ns3 =\n    max_concurrent_requests = 32\n');
      env = {...process.env, AWS_CONFIG_FILE: config};
    }
    await new Promise((resolveUpload, reject) => execFile('aws', args, { encoding: 'utf8', env }, (error, stdout, stderr) => {
      if (error) { error.message += `: ${stderr}`; reject(error); }
      else resolveUpload(stdout);
    }));
  }));
  const rejected = results.find(result => result.status === 'rejected');
  if (rejected) throw rejected.reason;
}

export async function publishChangedFiles(keys, uploadFiles) {
  const phases = [keys.filter(immutable), keys.filter(key => !immutable(key) && key !== 'availability/manifest.json'), keys.filter(key => key === 'availability/manifest.json')];
  for (const phase of phases) if (phase.length) await uploadFiles(phase);
}

function output(name, value) {
  if (process.env.GITHUB_OUTPUT) writeFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`, { flag: 'a' });
}

export async function deploy({ bucket, distribution }) {
  mkdirSync('.cache', { recursive: true });
  const publicationState = status => writeFileSync('.cache/publication-state.json', JSON.stringify({ status, scope, sourceCommit: process.env.ITSRUN_SOURCE_SHA }));
  publicationState('not_started');
  if (scope === 'data' ? !statSync(join(dist, 'availability/manifest.json')).isFile() :
      (!statSync(join(dist, 'index.html')).isFile() || !statSync(join(dist, 'service-worker.js')).isFile())) {
    throw new Error('dist/ is missing required entry files.');
  }
  const temporaryDirectory = mkdtempSync(join(tmpdir(), 'itsrun-deploy-'));
  try {
    const current = Object.fromEntries(Object.entries(buildManifest()).filter(([key]) => ownsKey(scope, key)));
    const previous = previousManifest(bucket, temporaryDirectory);
    const plan = deferFacilityDatePaths(
      planDeployment(previous.files, current),
      process.env.ITSRUN_DEFER_FACILITY_DATE_INVALIDATION === 'true',
    );
    const baseline = deferFacilityDatePaths(planDeployment(previous.files, current, true),
      process.env.ITSRUN_DEFER_FACILITY_DATE_INVALIDATION === 'true');
    console.log(`Delivery plan: ${scope} changed=${plan.changed.length} removed=${plan.removed.length} before=${baseline.paths.length} after=${plan.paths.length} deferred=${plan.deferredPaths.length}`);
    publicationState('started');
    await publishChangedFiles(plan.changed, keys => uploadFiles(bucket, keys, temporaryDirectory));
    publicationState('published');
    for (const key of plan.removed) aws('s3api', 'delete-object', '--bucket', bucket, '--key', key);

    let invalidationId = '';
    for (let offset = 0; offset < plan.paths.length; offset += 1000) {
      const paths = plan.paths.slice(offset, offset + 1000);
      invalidationId = aws('cloudfront', 'create-invalidation', '--distribution-id', distribution,
        '--paths', ...paths, '--query', 'Invalidation.Id', '--output', 'text');
      console.log(`CloudFront accepted: ${scope} paths=${paths.length} id=${invalidationId}`);
      // The CLI waiter sleeps 20s between checks. Poll briefly on a small
      // approval release, then keep the regular waiter for slow invalidations.
      let complete = false;
      if (scope === 'data' && process.env.ITSRUN_ODA_FAST === 'true') {
        for (let attempt=0; attempt<15; attempt++) {
          await new Promise(done => setTimeout(done, 2000));
          if (aws('cloudfront', 'get-invalidation', '--distribution-id', distribution,
            '--id', invalidationId, '--query', 'Invalidation.Status', '--output', 'text') === 'Completed') {
            complete = true;
            break;
          }
        }
      }
      if (!complete) aws('cloudfront', 'wait', 'invalidation-completed', '--distribution-id', distribution, '--id', invalidationId);
      const status = aws('cloudfront', 'get-invalidation', '--distribution-id', distribution,
        '--id', invalidationId, '--query', 'Invalidation.Status', '--output', 'text');
      if (status !== 'Completed') throw new Error(`CloudFront invalidation ${invalidationId} did not complete.`);
    }
    // Commit after required invalidations succeed. Deferred date-only paths become
    // visible when their normal CloudFront cache lifetime ends.
    const manifestFile = join(temporaryDirectory, 'current.json');
    if (previous.migrated || plan.changed.length || plan.removed.length) {
      writeFileSync(manifestFile, JSON.stringify({ version: 1, scope, sourceCommit: process.env.ITSRUN_SOURCE_SHA, files: current }));
      aws('s3', 'cp', manifestFile, `s3://${bucket}/${stateKey}`,
        '--cache-control', 'no-store', '--content-type', 'application/json', '--only-show-errors');
    }
    mkdirSync('.cache', { recursive: true });
    writeFileSync('.cache/deployment-plan.json', JSON.stringify({ ...plan, scope }));
    output('invalidation_id', invalidationId || 'skipped');
    output('invalidation_paths', plan.paths.length);
    output('changed_files', plan.changed.length);
    output('removed_files', plan.removed.length);
    process.stdout.write(`Content: ${plan.changed.length} changed, ${plan.removed.length} removed; ` +
      `CloudFront: ${plan.paths.length} paths${invalidationId ? ` (${invalidationId} completed)` : ' (skipped)'}` +
      `${plan.deferredPaths.length ? `; ${plan.deferredPaths.length} date-only paths deferred` : ''}.\n`);
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const [bucket, distribution] = process.argv.slice(2);
  if (!bucket || !distribution) throw new Error('Usage: node deploy-content.mjs BUCKET DISTRIBUTION');
  await deploy({ bucket, distribution });
}
