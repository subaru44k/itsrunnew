// Detect a full-page outage, not routine facility maintenance mentioned in a schedule.
export class OfficialSourceUnavailableError extends Error {
  constructor() {
    super('Official source HTTP 200 maintenance page; schedule unavailable');
    this.name = 'OfficialSourceUnavailableError';
  }
}

export function assertOfficialPageAvailable(html: string) {
  const headings = [...html.matchAll(/<(title|h1)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
    .map(match => match[2].replace(/<[^>]*>/g, '').replace(/\s/g, '').normalize('NFKC'));
  if (headings.some(text => /^(緊急メンテナンスのご案内|メンテナンスモード|ただいまメンテナンス中です)$/.test(text))) {
    throw new OfficialSourceUnavailableError();
  }
  if (headings.includes('404-NotFound')) throw Error('Official source HTTP 200 not-found page');
}

export async function fetchAyaseSchedule(url: string, request: typeof fetch, now: Date) {
  const response = await request(url, { signal: AbortSignal.timeout(20_000) });
  if (response.status !== 404 && (!response.ok || !/<title>\s*404 - Not Found\s*<\/title>/i.test(await response.clone().text())))
    return { response, url };

  // The provider can cache a not-found page for the permanent article URL.
  const dated = new URL(url);
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  dated.searchParams.set('availability', date.replaceAll('-', ''));
  const freshUrl = dated.href;
  return { response: await request(freshUrl, { signal: AbortSignal.timeout(20_000) }), url: freshUrl };
}
