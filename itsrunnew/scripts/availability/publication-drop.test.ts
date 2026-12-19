import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { describeDrop, findDrops, shouldHold } from './publication-drop.mjs';

const id = 'yoyogi-park-athletic-track';
const tracks = [{ id, name: { ja: '織田フィールド' } }];
const batch = (codes: string, offset = 0, hash = 'original') => [...codes].map((code, i) => {
  const date = '2026-12-' + String(i + offset + 1).padStart(2, '0');
  return { date, facilities: [{
    date, trackId: id, status: ({ a: 'available', p: 'partially_available', x: 'unavailable', u: 'unknown' } as Record<string, string>)[code],
    evidence: { sourceHash: hash }, unknownReason: code === 'u' ? 'source_changed' : null, source: {},
    periods: [{ from: code === 'p' ? '18:00' : '09:00', to: '21:00', status: 'available' }],
  }] };
});
const old = { startDate: '2026-12-01', sourceCommit: 'a' };
const next = { ...old, sourceCommit: 'b' };

describe('availability publication comparison', () => {
  it('compares only overlapping facility dates, excluding new and expired dates', () => {
    expect(findDrops(batch('auuu'), batch('uuuu', 1), tracks)).toEqual([]);
    expect(findDrops(batch('aaaaa'), batch('uuaaa'), tracks)).toEqual([]);
    expect(findDrops(batch('aaaaaaa'), batch('uuuaaaa'), tracks)).toEqual([]);
    expect(findDrops(batch('aaaaaa'), batch('uuuaaa'), tracks)[0].lostKnown).toBe(3);
    expect(findDrops(batch('au'), batch('uu'), tracks)[0].lostKnown).toBe(1);
    expect(findDrops(batch('uu'), batch('uu'), tracks)).toEqual([]);
  });

  it('reports a closure separately from loss of evidence, without blocking it', () => {
    const events = findDrops(batch('apax'), batch('xxxx'), tracks);
    expect(events[0]).toMatchObject({ lostKnown: 0, lostUsable: 3, knownBefore: 4 });
    expect(describeDrop(events[0])).toContain('休場情報');
    expect(shouldHold(old, next, events)).toBe(false);
  });

  it('holds same-day widespread parser failure only on an unchanged source and changed revision', () => {
    const events = findDrops(batch('apax'), batch('uuuu'), tracks);
    expect(shouldHold(old, next, events)).toBe(true);
    expect(shouldHold(old, old, events)).toBe(false);
    expect(shouldHold(old, { ...next, startDate: '2026-12-02' }, events)).toBe(false);
    expect(shouldHold(old, next, findDrops(batch('aaa'), batch('uuu', 0, 'new'), tracks))).toBe(false);
    expect(shouldHold(old, next, findDrops(batch('aaaaaa'), batch('uuuaaa'), tracks))).toBe(false);
  });

  it('detects lost Oda daytime supplements even if the evening stays open', () => {
    const prior = batch('aaa');
    prior[0].facilities[0].source = { supplement: { url: 'https://example.org' } };
    expect(findDrops(prior, batch('paa'), tracks)[0]).toMatchObject({ lostSupplement: 1, lostKnown: 0, lostUsable: 0 });
    expect(findDrops(prior, batch('aaa'), tracks)).toEqual([]);
  });

  it('distinguishes held, failed and verified notifications and does not require a report on read failure', () => {
    const dir = mkdtempSync(join(tmpdir(), 'itsrun-drops-'));
    try {
      const notify = (env: Record<string, string>) => {
        execFileSync(process.execPath, ['scripts/availability/publication-drop.mjs', 'notify', dir], { env });
        return readFileSync(join(dir, 'notification.txt'), 'utf8');
      };
      expect(notify({ COMPARE_RESULT: 'failure' })).toContain('比較に失敗');
      writeFileSync(join(dir, 'report.json'), JSON.stringify({ previous: 'prev', candidate: 'next', events: findDrops(batch('aaa'), batch('uuu'), tracks) }));
      expect(notify({ PUBLISH_RESULT: 'skipped' })).toContain('公開前に停止');
      expect(notify({ VERIFY_RESULT: 'failure' })).toContain('公開結果の確認が必要');
      const sent = notify({ VERIFY_RESULT: 'success' });
      expect(sent).toContain('公開・照合済み');
      expect(sent).toContain('織田フィールド');
      expect(sent).toContain('2026-12-03');
      expect(sent).toContain('source_changed');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
