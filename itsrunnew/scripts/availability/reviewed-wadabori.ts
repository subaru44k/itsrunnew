import type { PdfParseResult } from './pdf';

const hashes = {
  first: 'sha256:156a991789278e4c4037f290ea955c842027ad24657ff567e53f33b5d808dfd3',
  second: 'sha256:106d9f078347467eb07af8863d4f3d1517e9fcedef323567a05e0878a8de9cb1',
};

const revisedFirstHash = 'sha256:3a920d1c14435fa37be1240c76373d57395c8204f8dfd6ad27b00c91ddf7a1a1';

const januaryHashes = {
  first: 'sha256:7f1325e6727cc9e5cbe8512338b23d0de982fd390d3a14d441ae757f47090200',
  second: 'sha256:06740a813cd0e08e6b5552ee5dc49ed003d31ec073ad62b7a0271a5a3ea7f80a',
};

function reviewedJanuary(date: string, facility: 'first' | 'second', revised = false): PdfParseResult | null {
  if (!/^2027-01-(?:0[1-9]|[12]\d|3[01])$/.test(date)) return null;
  const day = Number(date.slice(8));
  const first = facility === 'first';
  const holiday = day <= 3;
  const maintenance = (first ? [8, 15, 22, 29] : [4, 12, 18, 25]).includes(day);
  const bookedBoth = (first ? [9, 10, 11, 17, 23, 24, 30, 31] : [10, 24]).includes(day);
  const bookedAfternoon = (first ? (revised ? [5, 7, 12, 14, 19, 21, 26, 28] : [7, 14, 21, 28]) : [17, 23, 30, 31]).includes(day);
  const fieldOpen = first || [6, 13, 16, 20, 27].includes(day);
  const periods = [['09:00', '12:00'], ['13:00', '17:00']].map(([from, to], index) => {
    const blocked = holiday || bookedBoth || (maintenance && (!first || index === 0)) ||
      (first && day === 4 && index === 0) || (bookedAfternoon && index === 1);
    return {
      from, to, status: blocked ? 'unavailable' as const : 'available' as const,
      scope: 'full_track' as const, eligibility: 'public' as const,
      conditions: [blocked ? holiday ? '年末年始休場' : maintenance ? '整備のため利用不可' : '団体貸切のため利用不可'
        : fieldOpen ? 'トラック・フィールドとも利用可能。' : 'トラックのみ利用可能。フィールドは対象外。'],
    };
  });
  const lunchClosed = holiday || (!first && (maintenance || day === 24));
  return {
    status: periods.every(period => period.status === 'unavailable') ? 'unavailable'
      : periods.every(period => period.status === 'available') ? 'available' : 'partially_available',
    periods, confidence: 'high', publishedAt: revised ? '2027-01-01' : '2026-11-25',
    warnings: ['夜間のご利用はお控えください。', '予定変更の可能性あり', 'ミニゴール・コーン等の使用はお控えください。',
      lunchClosed ? '12:00〜13:00も含め利用不可。' : '12:00〜13:00は判定対象外'],
  };
}

/** Reviewed December A3 PDFs, including the revised first stadium schedule. */
export function reviewedWadaboriPdf(hash: string, date: string, facility: 'first' | 'second'): PdfParseResult | null {
  if (facility === 'first' && hash === 'sha256:0a0c2d8a9b0534bbb904035fe73296d261a4b4b47b56e405930b3b4566a3b04b')
    return reviewedJanuary(date, facility, true);
  if (hash === januaryHashes[facility]) return reviewedJanuary(date, facility);
  const revised = facility === 'first' && hash === revisedFirstHash;
  if ((!revised && hash !== hashes[facility]) || !/^2026-12-(?:0[1-9]|[12]\d|3[01])$/.test(date)) return null;
  const day = Number(date.slice(8));
  const holiday = day >= 29;
  const maintenance = (facility === 'first' ? [4, 11, 18, 25] : [7, 14, 21, 28]).includes(day);
  const dedicated = [5, 12, 13, 20, 26, 27].includes(day);
  const afternoon = facility === 'first' && ([3, 10, 17, 24].includes(day) || (revised && [1, 8, 15, 22].includes(day)));
  const closed = holiday || dedicated || (facility === 'second' && maintenance);
  const periods = [['09:00', '12:00'], ['13:00', '17:00']].map(([from, to], index) => {
    const blocked = closed || (facility === 'first' && maintenance && index === 0) || (afternoon && index === 1);
    return { from, to, status: blocked ? 'unavailable' as const : 'available' as const,
      scope: 'full_track' as const, eligibility: 'public' as const,
      conditions: [blocked ? holiday ? '年末年始休場' : maintenance ? '整備のため利用不可' : '団体貸切のため利用不可'
        : facility === 'second' && ![2, 6, 9, 16, 19, 23].includes(day) ? 'トラックのみ利用可能。フィールドは対象外。' : 'トラック・フィールドとも利用可能。'],
    };
  });
  return {
    status: periods.every(p => p.status === 'unavailable') ? 'unavailable' : periods.every(p => p.status === 'available') ? 'available' : 'partially_available',
    periods, confidence: 'high', publishedAt: revised ? '2026-12-01' : '2026-10-25',
    warnings: [
      'PDF凡例が空欄を開放と明示', '夜間のご利用はお控えください。', '予定変更の可能性あり',
      ...(revised ? ['ミニゴール・コーン等の使用はお控えください。'] : []),
      ...(facility === 'second' ? ['空欄はトラックのみ利用可能。'] : []),
      ...(holiday ? ['12月29日〜1月3日は年末年始休み。1月の日別予定は別途確認してください。']
        : facility === 'second' && ([12, 13, 27].includes(day) || maintenance) ? ['12:00〜13:00も含め利用不可。'] : ['12:00〜13:00は判定対象外']),
    ],
  };
}
