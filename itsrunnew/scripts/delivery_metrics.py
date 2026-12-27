"""Read completed Production attempts only. Persist counters, never raw logs."""
import calendar
import datetime as dt
import io
import json
import os
import re
import subprocess
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path


def api(path):
    return subprocess.check_output(
        ['gh', 'api', f"repos/{os.environ['GITHUB_REPOSITORY']}/actions/{path}"],
        timeout=45, stderr=subprocess.DEVNULL)


def extract(log):
    records = []
    plans = []
    validation = None
    for line in log.splitlines():
        if not re.match(r'^\d{4}-\d\d-\d\dT\S+Z ', line):
            continue
        timestamp, message = line.split(' ', 1)
        if match := re.fullmatch(r'run=(\d+)', message):
            validation = int(match[1])
        if match := re.fullmatch(r'Delivery plan: (app|data) changed=(\d+) removed=(\d+) before=(\d+) after=(\d+) deferred=(\d+)', message):
            plans.append([match[1], *map(int, match.groups()[1:])])
        if match := re.fullmatch(r'CloudFront accepted: (?:app|data) paths=(\d+) id=([A-Za-z0-9_-]+)', message):
            records.append([timestamp[:7], match[2], int(match[1])])
        # Before instrumentation the deployer printed only the last ID.
        if not plans and (match := re.match(r'Content: \d+ changed, \d+ removed; CloudFront: (\d+) paths \(([A-Za-z0-9_-]+) completed\)', message)):
            records.append([timestamp[:7], match[2], int(match[1])])
    return records, plans, validation


def read_attempt(key):
    run, attempt = key.split('/')
    with zipfile.ZipFile(io.BytesIO(api(f'runs/{run}/attempts/{attempt}/logs'))) as archive:
        # Nested per-step files duplicate the top-level job transcripts.
        return [extract(archive.read(name).decode('utf-8-sig', 'replace'))
                for name in archive.namelist() if '/' not in name and name.endswith('.txt')]


def totals(history, now):
    ids = {ident: n for jobs in history.values() for records, _, _ in jobs
           for month, ident, n in records if month == now.strftime('%Y-%m')}
    paths = sum(ids.values())
    requests = sum((n + 999) // 1000 for n in ids.values())
    days = calendar.monthrange(now.year, now.month)[1]
    elapsed = max(1, now.day - 1 + (now.hour * 60 + now.minute) / 1440)
    forecast = round(paths * days / elapsed)
    return requests, paths, forecast


def cost(paths):
    return max(0, paths - 1000) * 0.005 * 150


def alert(paths):
    return '警告' if paths >= 900 else '注意' if paths >= 800 else ''


def timings(run):
    jobs = json.loads(api(f'runs/{run}/jobs?per_page=100'))['jobs']
    rows = []
    for job in jobs:
        for step in job['steps']:
            if not step.get('completed_at') or not step.get('started_at') or step['conclusion'] == 'skipped':
                continue
            seconds = (dt.datetime.fromisoformat(step['completed_at'].replace('Z', '+00:00')) -
                       dt.datetime.fromisoformat(step['started_at'].replace('Z', '+00:00'))).total_seconds()
            if re.match('Run |Verify |Validate |Generate |Refresh |Publish |Build |Compare |Type check|Rebuild |Restore an', step['name']):
                rows.append(f"| {step['name']} | {seconds:.0f} | {step['conclusion']} |")
    return rows


def previous_history():
    # Only reuse results of this workflow on protected master, never PR artifacts.
    runs = json.loads(api('workflows/delivery-metrics.yml/runs?branch=master&event=workflow_run&status=success&per_page=5'))
    for run in runs['workflow_runs']:
        artifacts = json.loads(api(f"runs/{run['id']}/artifacts"))['artifacts']
        for item in artifacts:
            if item['expired'] or not re.fullmatch(r'delivery-month-\d+', item['name']):
                continue
            with zipfile.ZipFile(io.BytesIO(api(f"artifacts/{item['id']}/zip"))) as archive:
                return json.loads(archive.read('delivery-month.json'))
    return {}


def main():
    now = dt.datetime.now(dt.timezone.utc)
    start = now.date().replace(day=1) - dt.timedelta(days=1)
    target = f"{int(os.environ['DEPLOY_RUN'])}/{int(os.environ['DEPLOY_ATTEMPT'])}"
    keys = {target}
    for page in range(1, 11):
        result = json.loads(api(f'workflows/deploy-production.yml/runs?branch=master&created=>={start}&per_page=100&page={page}'))
        if result['total_count'] > 1000:
            raise RuntimeError('Month exceeds Actions search limit; split the date range')
        for run in result['workflow_runs']:
            if run['status'] == 'completed':
                keys.update(f"{run['id']}/{i}" for i in range(1, run['run_attempt'] + 1))
        if page * 100 >= result['total_count']:
            break
    cache = Path('.cache/delivery-month.json')
    try:
        saved = previous_history()
    except (subprocess.SubprocessError, zipfile.BadZipFile, KeyError, ValueError):
        print('::warning::History unavailable; rebuilding from Production logs')
        saved = {}
    history = {k: saved[k] for k in keys if k in saved}
    restored = len(history)
    with ThreadPoolExecutor(4) as pool:
        tasks = {k: pool.submit(read_attempt, k) for k in keys - history.keys()}
        for key, task in tasks.items():
            try:
                history[key] = task.result()
            except (subprocess.SubprocessError, zipfile.BadZipFile):
                print(f'::warning::Missing Production log {key}')
    cache.parent.mkdir(exist_ok=True)
    cache.write_text(json.dumps(history))
    requests, paths, forecast = totals(history, now)
    missing = len(keys - history.keys())
    rows = [f'## Production 配信記録　{now:%Y-%m} UTC',
            f'前回から再利用 {restored} 件 ／ ログ再取得 {len(tasks)} 件。',
            f'対象 {target} ／ 未取得 {missing} 件。旧ログは完了分のみ。Preview・手動操作・他配信は対象外。',
            f'月累計 **{requests} リクエスト / {paths} パス** （約{cost(paths):.0f}円）',
            f'月末予測 **{forecast} パス** （約{cost(forecast):.0f}円）。経過日数で按分、初日は1日換算。',
            '従量課金の参考値。無料枠1,000を全て使える前提、超過 $0.005/パス、150円/USD、税別。実請求とは異なります。']
    if alert(paths):
        rows.append(f'**{alert(paths)}**　月800パスで注意、900パスで警告。')
        print(f'::warning::CloudFront {alert(paths)} {paths} paths')
    validation = None
    for records, plans, run in history.get(target, []):
        validation = run or validation
        for scope, changed, removed, before, after, deferred in plans:
            rows.append(f'**{scope}**　S3変更予定 {changed} / 削除 {removed}、無効化計画（従来 → 今回）{before} → {after}、延期 {deferred}、受付 {len(records)} 件 / {sum(r[2] for r in records)} パス')
    for name, run in [('Production', target.replace('/', '/attempts/')), ('master CI', validation)]:
        if run:
            steps = timings(run)
            if steps:
                rows.extend([f'### {name}　{run}', '処理 | 秒 | 結果\n---|---:|---\n' + '\n'.join(steps)])
    report = '\n\n'.join(rows)
    print(report)
    with open(os.environ['GITHUB_STEP_SUMMARY'], 'a') as output:
        print(report, file=output)
    if missing:
        raise RuntimeError('Incomplete monthly coverage; retry metrics only')


if __name__ == '__main__':
    main()
