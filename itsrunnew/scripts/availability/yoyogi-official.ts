import { createHash } from 'node:crypto';

function text(html: string) {
  return html.replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;|\s/gi, '').normalize('NFKC');
}

// Preserve links and images inside the reviewed section, even when they have no visible caption.
function digest(section: string) {
  if (/<(?:s|del|strike)\b|line-through|display:\s*none|\shidden\b/i.test(section)) return '';
  const resources = [...section.matchAll(/<(?:a|img)\b[^>]*?\s(?:src|href)\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]);
  if (resources.length !== (section.match(/<(?:a|img)\b/gi) ?? []).length) return '';
  return createHash('sha256').update(JSON.stringify([text(section), resources])).digest('hex');
}

// A banner outside the track section may also announce a closure. Exclude only known unrelated wording.
function hasAlert(html: string) {
  const outside = text(html.replace(/<img\b[^>]*\salt=["']([^"']*)["'][^>]*>/gi, ' $1 '))
    .replace('天候等により利用制限する場合があります。', '')
    .replace('スパイクは使用できません。', '')
    .replace('休場日毎週月曜日', '')
    .replace('休場催物等開催日', '')
    .replace('陸上競技場内のフィールドハウスをご利用ください。', '')
    .replace('通常営業とし、翌日を休業日とします。', '');
  return /陸上競技場|織田フィールド|休場|閉場|閉鎖|休園|臨時|(?:利用|使用|開放|営業)(?:を|の)?(?:停止|不可|中止|休止|制限|できません)|立入禁止|全施設|休業|貸切|一般開放/.test(outside);
}

// Reviewed against the three December facility fixtures. New rules or new attachments need review.
const rulesDigest = '6efb9c293c02db77cf80374514f5943b3aff9398337c34a97eb7b371ff9d99a7';
const originalNotice = '66b853cd89c6d1d7abaa403cdf648cc324e37c2d97421498e4b8b6db23376a39';
const reopeningNotice = '78867b44eddd54a86ae903d90d9411d1fb40f93f24f6adb6891321cd4b596e07';
const updatedNotice = '871fe53c87ad595cf4848815f36674570db3b094081ad5f9a8a4f7999d609856';
const reopening = '令和8年12月1日より陸上競技場の利用を再開いたします。';
const booking = '※貸切利用は1月から再開いたします。';
const inspection = '下記の期間は三種公認検定日及び認定更新に伴う検査と改修のため休業日となりますので、ご了承ください。利用停止期間:令和8年12月11日(金)~令和8年12月17日(木)';

// Undefined means that even the official rules are unverified. Otherwise return the matching
// notice versions required for supplemental slots. The original page hash stays in evidence.
export function reviewedYoyogiNotices(html: string, date: string): readonly string[] | undefined {
  if (!html.includes('/park/yoyogi/') || !text(html).includes('代々木公園')) return;
  const headings = [...html.matchAll(/<h3\b[^>]*>\s*陸上競技場\s*<\/h3>/gi)];
  if (headings.length !== 1) return;
  const heading = headings[0].index;
  const start = [...html.slice(0, heading).matchAll(/<div\b[^>]*class=["']imgBottom["'][^>]*>/gi)].at(-1)?.index;
  const end = html.indexOf('</div>', heading);
  if (start === undefined || end < 0 || hasAlert(html.slice(0, start) + html.slice(end))) return;
  const section = html.slice(start, end);
  const rules = section.indexOf('【一般開放日】');
  if (rules < 0 || digest(section.slice(rules)) !== rulesDigest) return;
  const intro = section.slice(0, rules);
  const introDigest = digest(intro);
  if (!introDigest) return;
  if (introDigest === 'f8ddc4077810fb6202d13a10057ff5f6004832979fc982a3732443806a3d2456') return [originalNotice];

  const images = [...intro.matchAll(/<img\b[^>]*\ssrc\s*=\s*["']([^"']+)["']/gi)].map(m => decodeURIComponent(m[1]));
  if (images.length !== (intro.match(/<img\b/gi) ?? []).length || /<a\b/i.test(intro)) return;
  const photo = '/park/yoyogi/assets/images/kyougizyou_R_000.webp';
  const poster = '/park/yoyogi/assets/20261027陸上競技場利用停止のお知らせ (002).jpeg';
  if (images.some(src => src !== photo && src !== poster)) return;
  const body = text(intro);
  if (date < '2026-12-19') {
    return body === '陸上競技場' + reopening + booking + inspection && images.includes(poster) ? [reopeningNotice] : undefined;
  }
  // Either page can retire the expired inspection first. Never strip an arbitrary dated warning.
  const active = body.replace(inspection, '').replace(reopening, '').replace(booking, '');
  if (active !== '陸上競技場') return;
  return [reopeningNotice, updatedNotice];
}

export function yoyogiNoticeDigest(html: string) {
  const sections = html.match(/<section class="news-detail news_area">[\s\S]*?<\/section>/g);
  if (sections?.length !== 1) return '';
  const title = sections[0].match(/<h1[^>]*>([^<]+)<\/h1>/)?.[1];
  if (!title) return '';
  return hasAlert(html.replace(sections[0], '').replaceAll(title, '')) ? '' : digest(sections[0]);
}
