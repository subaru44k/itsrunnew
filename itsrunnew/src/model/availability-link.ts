import type { TrackAvailability } from './availability';
import type { TrackFacility } from './tracks';

export function availabilityActionUrl(
  track: TrackFacility,
  availability: TrackAvailability | null | undefined,
) {
  if (availability && availability.status !== 'unknown' && availability.evidence.collector.startsWith('official-schedule-')) {
    return availability.source.url;
  }
  return track.urls.schedule
    || availability?.source.landingPageUrl
    || availability?.source.url
    || track.urls.individualUse
    || track.urls.official;
}
