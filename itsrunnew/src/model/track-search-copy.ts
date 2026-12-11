type Locale = 'ja' | 'en';

type TrackSearchFacts = {
  name: Record<Locale, string>;
  individualUse: { status: string; openingHours: string | null; feeUnit: string | null };
};

type SearchMetadata = { title: string; description: string };

export function hasGeneralOpening(track: TrackSearchFacts) {
  const { status, openingHours, feeUnit } = track.individualUse;
  return status === 'available' && [openingHours, feeUnit].some(value => value?.includes('一般開放'));
}

export function trackScheduleHeading(english: boolean, generalOpening: boolean, mode: 'schedule' | 'confirmation' | 'both') {
  if (mode === 'confirmation') {
    if (generalOpening) return english ? 'How to confirm general opening and individual use' : '一般開放・個人利用の確認方法';
    return english ? 'How to confirm individual use' : '個人利用の確認方法';
  }
  if (generalOpening) {
    if (mode === 'both') return english ? 'General opening and individual-use schedule and confirmation' : '一般開放・個人利用スケジュールと確認方法';
    return english ? 'General opening and individual-use schedule' : '一般開放・個人利用スケジュール';
  }
  if (mode === 'both') return english ? 'Individual-use schedule and confirmation' : '個人利用スケジュール・確認方法';
  return english ? 'Individual-use schedule' : '個人利用スケジュール';
}

export function trackSearchMetadata(track: TrackSearchFacts, locale: Locale, override?: Partial<SearchMetadata>): SearchMetadata {
  const name = track.name[locale];
  const english = locale === 'en';
  const generalOpening = hasGeneralOpening(track);
  const heading = trackScheduleHeading(english, generalOpening, 'both');
  const title = english ? `${name} | ${heading} - ItsRun` : `${name}の${heading} - いつラン`;
  const use = generalOpening ? (english ? 'general opening and individual use' : '一般開放・個人利用') : (english ? 'individual use' : '個人利用');
  const description = track.individualUse.status !== 'available'
    ? (english ? `Check individual-use conditions, official contacts and nearby tracks for ${name}.` : `${name}の個人利用の可否・確認方法と、公式の問い合わせ先、周辺の陸上トラックを案内します。`)
    : english
    ? `Check opening dates and hours for ${use} at ${name}, how to confirm them with the facility, and nearby tracks.`
    : `${name}の${use}の開放日・時間帯と、公式の確認先を案内します。指定日の利用状況や周辺の陸上トラックも確認できます。`;
  return { title: override?.title ?? title, description: override?.description ?? description };
}
