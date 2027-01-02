import { describe, expect, it } from 'vitest';
import { athletes } from './athlete-archives';
import nozomi from './nozomi-results.json';
import ryuji from './ryuji-results.json';
import regionalEvidence from '../../../research/athlete-archives/regional-source-evidence.json';
import ekidenEvidence from '../../../research/athlete-archives/ekiden-source-evidence.json';

describe('athlete archive source data', () => {
  for (const [id, athlete] of Object.entries(athletes)) {
    it(`${id} preserves dated, distinct races and valid official sources`, () => {
      const keys = athlete.results.map(race => `${race.date}|${race.competition}|${race.event}|${race.round}`);
      expect(new Set(keys).size).toBe(keys.length);
      expect(athlete.results.map(race => race.date)).toEqual(athlete.results.map(race => race.date).sort().reverse());
      for (const race of athlete.results) {
        expect(race.date).toMatch(/^20\d{2}-\d{2}-\d{2}$/);
        expect(race.mark).toBeTruthy();
        if (race.ekiden) {
          expect(Number.isInteger(race.ekiden.rank) && race.ekiden.rank > 0).toBe(true);
          expect(race.ekiden.section).toBeGreaterThan(0);
          expect(race.ekiden.distanceKm).toBeGreaterThan(0);
          expect(race.ekiden.team).toBeTruthy();
          expect(race.event).toBe('Ekiden');
          expect(race.place).toBe('');
          expect(ekidenEvidence.some(source => source.records.some(record => record.athlete === id && record.date === race.date && record.section === race.ekiden?.section && record.mark === race.mark && record.sectionRank === race.ekiden?.rank))).toBe(true);
        } else if (race.regionalSourceId) {
          const source = regionalEvidence.find(source => source.sourceId === race.regionalSourceId);
          expect(source?.sha256).toMatch(/^[a-f0-9]{64}$/);
          expect(source?.records.some(record => record.athlete === id && record.date === race.date && record.mark === race.mark && record.round === race.round && record.place === race.place)).toBe(true);
          expect(race.sourceUrl.split('#')[0]).toBe(source?.url);
        } else expect(race.sourceUrl).toMatch(/^https:\/\/worldathletics\.org\/(competition\/calendar-results\/results\/\d+\?eventId=\d+|athletes\/_\/\d+)$/);
      }
    });
  }
  it('retains prefectural heats, finals and non-starts without counting aggregate lists twice', () => {
    const honda = athletes['ojiro-honda'].results.filter(r => r.date === '2023-05-26');
    expect(honda.map(r => r.mark).sort()).toEqual(['3:57.53', '4:06.38']);
    const niizuma = athletes['haruki-niizuma'].results.filter(r => r.date === '2025-06-01');
    expect(niizuma).toHaveLength(1);
    expect(niizuma[0]).toMatchObject({ mark: '14:07.33', round: 'F2', place: '1' });
    expect(athletes['yota-mashiko'].results.find(r => r.date === '2024-05-25')).toMatchObject({ mark: 'DNS', place: '' });
  });
  it('uses the actual date and distance of local relays instead of their URL year', () => {
    expect(athletes['haruki-niizuma'].results.find(r => r.date === '2026-02-01')).toMatchObject({ mark: '13:41', ekiden: { section: 7, distanceKm: 4.8, rank: 1 } });
    expect(athletes['ojiro-honda'].results.find(r => r.date === '2026-02-01')).toMatchObject({ mark: '34:44', ekiden: { section: 1, distanceKm: 12.1, rank: 1 } });
  });
  it('preserves tied stage winners and their stage distance without using the cumulative time', () => {
    const race = athletes['yota-mashiko'].results.find(race => race.date === '2026-11-01');
    expect(race).toMatchObject({ mark: '30:51', place: '', ekiden: { section: 2, distanceKm: 11.1, rank: 1, rankTied: true, record: '区間新記録' } });
  });
  it('keeps slow results and distinguishes stage rank from team position', () => {
    const race = athletes['yota-mashiko'].results.find(race => race.date === '2025-03-23');
    expect(race).toMatchObject({ mark: '30:53', ekiden: { section: 4, distanceKm: 9.1, rank: 75 } });
    expect(athletes['ojiro-honda'].results.find(race => race.date === '2023-12-24')).toMatchObject({ mark: '8:30', ekiden: { rank: 10, section: 2, distanceKm: 3 } });
  });
  it('keeps Honda’s 2026 Japanese Championships heat and final separate', () => {
    const races = athletes['ojiro-honda'].results.filter(race => race.competitionId === '7237909' && race.event === '1500 Metres');
    expect(races.map(race => race.mark).sort()).toEqual(['3:37.53', '3:40.49']);
  });
  it('identifies Niizuma as Haruki and retains historical U16 results without broken null links', () => {
    expect(athletes['haruki-niizuma'].worldAthleticsId).toBe(15005774);
    const races = athletes['haruki-niizuma'].results.filter(race => race.date === '2021-10-22');
    expect(races.map(race => race.mark).sort()).toEqual(['2:32.83', '2:33.10']);
    expect(races.every(race => race.sourceUrl.endsWith('/15005774'))).toBe(true);
  });
  it('preserves Mashiko’s road result as a different discipline from track', () => {
    expect(athletes['yota-mashiko'].results).toContainEqual(expect.objectContaining({ date: '2026-09-19', event: '5 Kilometres Road', mark: '13:50', place: '40.' }));
  });
});

describe('Rui Suzuki archive', () => {
  it('uses the Waseda long-distance runner’s identity and official outward Hakone result', () => {
    const suzuki = athletes['rui-suzuki'];
    expect(suzuki.worldAthleticsId).toBe(15005772);
    expect(suzuki.results[0]).toMatchObject({
      date: '2027-01-02', mark: '1:06:46',
      ekiden: { section: 2, distanceKm: 23.1, rank: 1, team: '早稲田大学' },
      sourceUrl: 'https://www.hakone-ekiden.jp/_assets/2027/103hakone_ourokoisiki.pdf#page=1',
    });
    expect(suzuki.results.find(r => r.date === '2026-04-11')).toMatchObject({
      event: '5000 Metres', mark: '13:20.64', round: 'F4', place: '6.',
    });
    expect(suzuki.results.find(r => r.date === '2026-09-19')).toMatchObject({
      event: '5 Kilometres Road', mark: '13:38', place: '28.',
    });
    expect(suzuki.results.find(r => r.date === '2026-11-01')).toMatchObject({
      mark: '34:31', ekiden: { section: 5, distanceKm: 12.4, rank: 1, record: '区間新記録' },
    });
    expect(suzuki.results.filter(r => r.date === '2023-05-11').map(r => r.mark).sort()).toEqual(['3:52.07', '4:00.19']);
    expect(suzuki.results.find(r => r.date === '2021-08-19')).toMatchObject({ mark: '8:35.54', place: '1' });
    expect(suzuki.results.at(-1)).toMatchObject({ date: '2020-11-23', mark: '8:57.93', place: '2' });
  });
});


describe('2026 year-end and 2027 New Year results', () => {
  it('uses the official women’s division and unadjusted road mile time for Tanaka', () => {
    const results = nozomi.filter(race => race.date === '2026-12-12');
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ event: '1MR', mark: '4:30.13', place: 7, sourceUrl: 'https://2026media.honolulumarathon.org/pro-races' });
  });
  it('uses Miura’s official section rank rather than the tied displayed second-place time or team place', () => {
    const results = ryuji.filter(race => race.date === '2027-01-01');
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ event: '1区 12.3km', mark: '34:30', place: 3, sourceUrl: 'https://gold.jaic.org/jaic/res2027/nyeki/pcsp/rel00101.html' });
  });
  it('uses each runner’s section rank and time from the final outward official sheet', () => {
    const expected = [
      ['ojiro-honda', 1, 21.3, '1:04:49', 14],
      ['rui-suzuki', 2, 23.1, '1:06:46', 1],
      ['haruki-niizuma', 3, 21.4, '1:02:08', 4],
      ['yota-mashiko', 4, 20.9, '1:05:23', 11],
    ] as const;
    for (const [id, section, distanceKm, mark, rank] of expected) {
      const results = athletes[id].results.filter(race => race.date === '2027-01-02');
      expect(results).toHaveLength(1);
      expect(results[0]).toMatchObject({ mark, place: '', sourceUrl: 'https://www.hakone-ekiden.jp/_assets/2027/103hakone_ourokoisiki.pdf#page=1', ekiden: { section, distanceKm, rank, team: '早稲田大学' } });
    }
  });
});
