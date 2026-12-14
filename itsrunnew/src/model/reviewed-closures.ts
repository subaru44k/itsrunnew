const arakawaTodabashiClosure = {
  trackId: 'arakawa-todabashi-athletic-track',
  from: '2026-10-01',
  through: '2027-07-31',
  publishedAt: '2026-09-11',
  url: 'https://www.shisetsu-tds.jp/tokyo-itabashi-arakawatodabashi-rikujou/news/%e8%8d%92%e5%b7%9d%e6%88%b8%e7%94%b0%e6%a9%8b%e9%99%b8%e4%b8%8a%e7%ab%b6%e6%8a%80%e5%a0%b4%e3%80%80%e4%bc%91%e5%a0%b4%e3%81%ae%e3%81%8a%e7%9f%a5%e3%82%89%e3%81%9b/',
  title: {
    ja: '2027年7月31日まで休場予定',
    en: 'Closure planned through July 31, 2027',
  },
  reason: {
    ja: '改修工事のため。工事後の開場日は公式情報をご確認ください。',
    en: 'Closed for renovation. Check the official site for reopening updates.',
  },
} as const;

// Reviewed official exception, not a recurring rule. Outside its inclusive
// dates it says nothing about availability or reopening.
export function reviewedClosureFor(trackId: string, date: string) {
  const closure = arakawaTodabashiClosure;
  return trackId === closure.trackId && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= closure.from && date <= closure.through
    ? closure
    : null;
}
