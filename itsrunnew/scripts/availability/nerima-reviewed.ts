import type { PdfParseResult } from './pdf';
import type { AvailabilityPeriod } from '../../src/model/availability';

export const nerimaReviewedPdfHash = 'sha256:b76afbae515b271ce8b99b477e8669f9825acb70a3d1a40f0700d8fc5f2a1e5f';
export const nerimaOctober16PdfHash = 'sha256:2bb147e1a314fe7517e8a33b3ab670470065c326f0105ebf93cdd07ffd9768f0';
export const nerimaOctober20PdfHash = 'sha256:635046cef4cf10eccc7d765c02b325a3e456abd41b815d4aa4362f7a94c5ddd1';
export const nerimaOctober23PdfHash = 'sha256:f1a4d6d0c0077c1581ef813fc72d3c65c83dba252af1a2e4ed8399cd1e1734c9';
export const nerimaOctober27PdfHash = 'sha256:ebc422b517fd3dc18f90a8672d85b15073fe77b1cfa2a51cdc46bbf4572a692f';
export const nerimaOctober30PdfHash = 'sha256:7d4f98c05268af7e9e31bc4a40aa5a7e2d32911cb6e4f82dc88cb56313412b67';
export const nerimaNovember2PdfHash = 'sha256:f2b859ddf6d30597b108165af22022be2f36e09ba5db8d70ac39f6e972aea080';
export const nerimaNovember6PdfHash = 'sha256:8edb48aabacca9e2a9a32c6750901883ffd2eec4060d1be8a27d2c2d092ab21c';
export const nerimaNovember10PdfHash = 'sha256:f86450b13d051c650918cdb8b615ec83ac3e9cc9d1fd65ebbe6d2db07272f486';
export const nerimaNovember13PdfHash = 'sha256:cf9300ef6e8092d5bc6b0cddd0a4052b46aebf40401f139e499d4f6943b7235a';
export const nerimaNovember17PdfHash = 'sha256:45ce921efb45d0b5f9e32e281a975fce9d20aacdb89c7f1fab7b9595831762c5';
export const nerimaNovember20PdfHash = 'sha256:a24034aac03c6503964c3db3a615d4b91b386f0ba835b2e7469c4ec1833d03cd';
export const nerimaNovember24PdfHash = 'sha256:c15fe893bed5c3c1f51249178525a8321225773aa5a5b36878a8c85633f120dc';
export const nerimaNovember27PdfHash = 'sha256:6fa45fce965cfa3442f10c82754416f558ffb8bfe1b2f53b6df97af973eae07d';
export const nerimaDecember1PdfHash = 'sha256:ae0c8a6c654139090eb797bdbdd53f619a76c2af5711addc997ec554d80333c7';
export const nerimaDecember4PdfHash = 'sha256:cc4be3234a36488385e3f7309c2aa75a11047662433bb6774bca009afc0f1841';
export const nerimaDecember8PdfHash = 'sha256:a3755f03439d8894e464436794e4297ddd381bc58bf77132f6a3c30bf9c17a39';
export const nerimaDecember11PdfHash = 'sha256:79992e4952e8af6f3b741445529fa0a8fd408d21beb5252a6aaa03d09b08faff';
export const nerimaDecember15PdfHash = 'sha256:87584ecadb599694c29a680567693a2e3a27814f470cbe31391752737d39e590';
export const nerimaDecember18PdfHash = 'sha256:35b49c602ec90562a62442e53ca7894b41b2fd4b6f6d4c7df6a6d8225ac91c6e';
export const nerimaDecember22PdfHash = 'sha256:e10fabd5e43dbdd5f25b0af3e740bc330e442f7649a843ec3891678c9b293dd0';
export const nerimaDecember25PdfHash = 'sha256:151781b3551a059b968eca3d46abfcb1f07568a4c9c547aadea4d10b8690e560';
export const isReviewedNerimaPdf = (hash: string) => hash === nerimaDecember25PdfHash || hash === nerimaDecember22PdfHash || hash === nerimaDecember18PdfHash || hash === nerimaDecember15PdfHash || hash === nerimaDecember11PdfHash || hash === nerimaDecember8PdfHash || hash === nerimaDecember4PdfHash || hash === nerimaReviewedPdfHash || hash === nerimaOctober16PdfHash || hash === nerimaOctober20PdfHash || hash === nerimaOctober23PdfHash || hash === nerimaOctober27PdfHash || hash === nerimaOctober30PdfHash || hash === nerimaNovember2PdfHash || hash === nerimaNovember6PdfHash || hash === nerimaNovember10PdfHash || hash === nerimaNovember13PdfHash || hash === nerimaNovember17PdfHash || hash === nerimaNovember20PdfHash || hash === nerimaNovember24PdfHash || hash === nerimaNovember27PdfHash || hash === nerimaDecember1PdfHash;
export const nerimaGuideUrl = 'https://www.city.nerima.tokyo.jp/shisetsu/koen/undo/nerima.files/kakuninnhouhou_kaihoujoukyou.pdf';
export const nerimaReviewedGuideHash = 'sha256:464257780a924b091241d55a04d062addbb507d535316a043a14b0c2524a4ffb';

// Finite corrections for reviewed raster tables. No OCR inference or date extrapolation.
export function reviewedNerimaPdf(sourceHash: string, date: string): PdfParseResult | null {
  if (!isReviewedNerimaPdf(sourceHash)) return null;
  const october16 = sourceHash === nerimaOctober16PdfHash;
  const october20 = sourceHash === nerimaOctober20PdfHash;
  const october23 = sourceHash === nerimaOctober23PdfHash;
  const october27 = sourceHash === nerimaOctober27PdfHash;
  const october30 = sourceHash === nerimaOctober30PdfHash;
  const november2 = sourceHash === nerimaNovember2PdfHash;
  const november6 = sourceHash === nerimaNovember6PdfHash;
  const november10 = sourceHash === nerimaNovember10PdfHash;
  const november13 = sourceHash === nerimaNovember13PdfHash;
  const november17 = sourceHash === nerimaNovember17PdfHash;
  const november20 = sourceHash === nerimaNovember20PdfHash;
  const november24 = sourceHash === nerimaNovember24PdfHash;
  const november27 = sourceHash === nerimaNovember27PdfHash;
  const december1 = sourceHash === nerimaDecember1PdfHash;
  const december4 = sourceHash === nerimaDecember4PdfHash;
  const december8 = sourceHash === nerimaDecember8PdfHash;
  const december11 = sourceHash === nerimaDecember11PdfHash;
  const december15 = sourceHash === nerimaDecember15PdfHash;
  const december18 = sourceHash === nerimaDecember18PdfHash;
  // Identical overlapping cells. January 4 is labelled Thursday, inconsistent with 2027.
  const december25 = sourceHash === nerimaDecember25PdfHash;
  const december22 = december25 || sourceHash === nerimaDecember22PdfHash;
  const winterHours = december22 || december18 || december15 || december11 || december8 || december4 || december1 || november27 || november24 || november20 || november17 || november13 || november10 || november6 || october27 || october30 || november2;
  const publishedAt = december25 ? '2026-12-25' : december22 ? '2026-12-22' : december18 ? '2026-12-18' : december15 ? '2026-12-15' : december11 ? '2026-12-11' : december8 ? '2026-12-08' : december4 ? '2026-12-04' : december1 ? '2026-12-01' : november27 ? '2026-11-27' : november24 ? '2026-11-24' : november20 ? '2026-11-20' : november17 ? '2026-11-17' : november13 ? '2026-11-13' : november10 ? '2026-11-10' : november6 ? '2026-11-06' : november2 ? '2026-11-02' : october30 ? '2026-10-30' : october27 ? '2026-10-27' : october23 ? '2026-10-23' : october20 ? '2026-10-20' : october16 ? '2026-10-16' : '2026-10-13';
  const endDate = december25 ? '2027-01-03' : december22 ? '2026-12-28' : december18 ? '2026-12-24' : december15 ? '2026-12-21' : december11 ? '2026-12-17' : december8 ? '2026-12-14' : december4 ? '2026-12-10' : december1 ? '2026-12-07' : november27 ? '2026-12-03' : november24 ? '2026-11-30' : november20 ? '2026-11-26' : november17 ? '2026-11-23' : november13 ? '2026-11-19' : november10 ? '2026-11-16' : november6 ? '2026-11-12' : november2 ? '2026-11-09' : october30 ? '2026-11-05' : october27 ? '2026-11-02' : october23 ? '2026-10-29' : october20 ? '2026-10-26' : october16 ? '2026-10-22' : '2026-10-19';
  if (date < publishedAt || date > endDate) {
    return {
      status: 'unknown', periods: [], unknownReason: 'outside_published_period',
      publishedAt, warnings: ['直近1週間の公開範囲外'],
    };
  }
  const halfMorning = december22 ? ['2026-12-22', '2026-12-23'].includes(date) : december18 ? ['2026-12-22', '2026-12-23'].includes(date) : december15 || december11 ? date === '2026-12-15' || date === '2026-12-16' : december8 ? date === '2026-12-08' : december4 ? ['2026-12-04', '2026-12-08'].includes(date) : december1 ? date === '2026-12-04' : november27 ? false : november24 ? date === '2026-11-24' : november20 ? date === '2026-11-24' : november17 ? date === '2026-11-17' : november13 ? date === '2026-11-17' : november10 ? date === '2026-11-11' : november6 ? date === '2026-11-11' : november2 ? false : october27 || october23 ? date === '2026-10-28' : october20 || october16 ? date === '2026-10-21' : date === '2026-10-13';
  const halfAfternoon = december22 ? date === '2026-12-22' : december18 ? ['2026-12-21', '2026-12-22'].includes(date) : december15 ? date === '2026-12-21' : december11 ? date === '2026-12-11' || date === '2026-12-14' : december8 ? ['2026-12-11', '2026-12-14'].includes(date) : december4 ? ['2026-12-04', '2026-12-07'].includes(date) : december1 ? ['2026-12-04', '2026-12-07'].includes(date) : november27 || november24 ? date === '2026-11-27' : november17 ? date === '2026-11-17' : november13 ? date === '2026-11-17' : november10 ? date === '2026-11-13' : (november2 || november6) && ['2026-11-06', '2026-11-09'].includes(date);
  const halfNoon = december22 ? false : december18 ? false : december15 || december11 ? date === '2026-12-16' : december8 ? false : december4 ? date === '2026-12-04' : december1 ? date === '2026-12-04' : (october20 || october16) && date === '2026-10-21';
  const greenNoon = december22 ? ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-27'].includes(date) : december18 ? date >= '2026-12-21' : december15 ? ['2026-12-15', '2026-12-17', '2026-12-21'].includes(date) : december11 ? date !== '2026-12-13' && date !== '2026-12-16' : december8 ? date !== '2026-12-13' : december4 ? date >= '2026-12-07' : december1 ? ['2026-12-01', '2026-12-02'].includes(date) : november27 ? ['2026-11-27', '2026-11-29', '2026-12-01', '2026-12-02'].includes(date) : november24 ? date !== '2026-11-28' && date !== '2026-11-30' : november20 ? ['2026-11-20', '2026-11-24', '2026-11-25', '2026-11-26'].includes(date) : november17 ? ['2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20'].includes(date) : november13 ? ['2026-11-14', '2026-11-17', '2026-11-18'].includes(date) : november10 ? ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-14'].includes(date) : november6 ? ['2026-11-06', '2026-11-09', '2026-11-11', '2026-11-12'].includes(date) : november2 ? ['2026-11-05', '2026-11-06', '2026-11-09'].includes(date) : october30 ? date === '2026-11-05' : october27 ? ['2026-10-27', '2026-10-28', '2026-10-29'].includes(date) : october23 ? ['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29'].includes(date) : october20 ? ['2026-10-20', '2026-10-22', '2026-10-26'].includes(date) : october16 ? date === '2026-10-22' : date === '2026-10-13';
  const fullTrack = december22 ? ['2026-12-25', '2026-12-27'].includes(date) : december18 || december15 ? date === '2026-12-18' : december11 ? date === '2026-12-11' || date === '2026-12-12' : december8 ? ['2026-12-11', '2026-12-12'].includes(date) : december4 ? date === '2026-12-07' : december1 ? date === '2026-12-02' : november27 ? ['2026-11-27', '2026-11-29', '2026-12-02'].includes(date) : november24 ? ['2026-11-25', '2026-11-27', '2026-11-29'].includes(date) : november20 ? ['2026-11-20', '2026-11-25'].includes(date) : november17 ? ['2026-11-18', '2026-11-19', '2026-11-20'].includes(date) : november13 ? ['2026-11-14', '2026-11-18'].includes(date) : november10 ? ['2026-11-10', '2026-11-14'].includes(date) : november2 || november6 ? date === '2026-11-06' : october27 || october23 ? date === '2026-10-27' : october20 && date === '2026-10-20';
  const fullTrackAfternoon = december22 ? date === '2026-12-27' : december18 || december15 ? fullTrack : december11 ? date === '2026-12-12' : december8 ? date === '2026-12-12' : december4 ? false : december1 ? false : november27 || november24 ? date === '2026-11-29' : november20 ? false : november17 ? date === '2026-11-19' : november13 ? date === '2026-11-14' : fullTrack && (november10 || (!november2 && !november6));
  const trackConditions = ['陸上トラック優先利用時間。ボール類の使用不可。'];
  const hasAvailability = fullTrack || halfMorning || halfNoon || greenNoon || halfAfternoon;
  const halfConditions = ['陸上競技場の半面のみ一般開放。団体利用区画には入れません。'];
  const maintenance = (november27 || november24) && date === '2026-11-30';
  const closedConditions = [december25 && date >= '2026-12-29' ? '年末年始のため終日休園。' : maintenance ? '施設整備のため終日休園。' : '団体貸切のため個人利用不可。'];
  const periods: AvailabilityPeriod[] = [
    {
      from: '09:00', to: '12:00', status: fullTrack || halfMorning ? 'available' : 'unavailable',
      scope: halfMorning ? 'lane_subset' : 'full_track', eligibility: 'public',
      conditions: fullTrack ? trackConditions : halfMorning ? halfConditions : closedConditions,
    },
    {
      from: '12:00', to: '15:00', status: halfNoon || greenNoon ? 'available' : 'unavailable',
      scope: halfNoon || greenNoon ? 'lane_subset' : 'full_track', eligibility: 'public',
      conditions: halfNoon ? halfConditions : greenNoon
        ? ['人工芝グラウンド優先。陸上トラック端の緑レーンのみジョギング・ウォーキング可。陸上競技の練習・幅跳びレーンは利用不可。']
        : closedConditions,
    },
    {
      from: '15:00', to: '17:00', status: fullTrackAfternoon || halfAfternoon ? 'available' : 'unavailable', scope: halfAfternoon ? 'lane_subset' : 'full_track',
      eligibility: 'public', conditions: fullTrackAfternoon ? trackConditions : halfAfternoon ? halfConditions : closedConditions,
    },
    // The October 27/30 tables and current winter facility hours end at 17:00.
    // Keep the historical uncertainty only for the older reviewed packets.
    ...(!winterHours ? [{
      from: '17:00', to: '18:00', status: 'unknown' as const, scope: 'unknown' as const, eligibility: 'unknown' as const,
      conditions: ['10月の施設案内は18時までですが、週間予定表は17時までの掲載です。この時間帯は公式情報をご確認ください。'],
    }] : []),
  ];
  return {
    status: hasAvailability ? 'partially_available' : winterHours ? 'unavailable' : 'unknown', periods,
    unknownReason: hasAvailability || winterHours ? undefined : 'insufficient_information',
    publishedAt, confidence: 'high',
    warnings: [
      '混雑状況により利用人数・利用時間の制限や予定変更があります。',
      ...(december22 || december18 || december15 || december11 || december8 || december4 ? ['一般開放中は部活動などの団体で施設を占有しないでください。'] : []),
      ...(!winterHours ? ['週間表と施設案内の終了時刻に差があるため、17時以降を利用不可と断定しません。'] : []),
    ],
  };
}
