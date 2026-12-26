import { digest, type AiPacket, type AiRow } from './ai-runtime';

const landing = 'https://www.se-sports.or.jp/facility/sougou/';
const reviewedNotices = [
  {
    date: '2026-12-26',
    url: 'https://www.se-sports.or.jp/news/24022/',
    hash: '0412a07c021defc482ca46600b052fe30788a1ecb63349340a140fbf430b64d1',
    condition: '当日の公式案内では、陸上競技場の個人利用はできません。',
    location: '12月26日 個人利用可能時間帯',
  },
  {
    date: '2026-12-25',
    url: 'https://www.se-sports.or.jp/news/24007/',
    hash: '4fc947ba4b14438a754e83fa20b8271d5214e5436a1f1398c449ae3716a6be62',
    condition: '当日の公式案内では、陸上競技場の個人利用はできません。',
    location: '12月25日 個人利用可能時間帯',
  },
  {
    date: '2026-11-22',
    url: 'https://www.se-sports.or.jp/news/23438/',
    hash: 'c5538d076b271e2282d53ba7ae8c336a6f2a4aabcaf925365fa04ffe9fc824a3',
    condition: '当日の個人開放はエアーライフル場と洋弓場のみで、陸上競技場は個人利用できません。',
    location: '11月22日 個人利用可能時間帯',
  },
  {
    date: '2026-11-24',
    url: 'https://www.se-sports.or.jp/news/23447/',
    hash: '4d26bde7e580a89a844fc31f95fdcf0e7e2d456d71dcbf8e9340f72574cd1201',
    condition: '当日の公式案内では、陸上競技場の個人利用はできません。',
    location: '11月24日 個人利用可能時間帯',
  },
  {
    date: '2026-11-25',
    url: 'https://www.se-sports.or.jp/news/23492/',
    hash: '47b266a39be352b9c92d3d39bf1ff670833174b9c35ee357df933a6866569d83',
    condition: '当日の公式案内では、陸上競技場の個人利用はできません。',
    location: '11月25日 個人利用可能時間帯',
  },
  {
    date: '2026-11-28',
    url: 'https://www.se-sports.or.jp/news/23559/',
    hash: '635338b4e0d3df29d8a4ee6ded9b76d13b124243db44edc274fea3eae85be1de',
    condition: '当日の公式案内では、陸上競技場の個人利用はできません。',
    location: '11月28日 個人利用可能時間帯',
  },
  {
    date: '2026-12-03',
    url: 'https://www.se-sports.or.jp/news/23658/',
    hash: '59cda2a832bec485b860435ee685aac122d11ab2d7fdc6512f59edd7dba90b51',
    condition: '当日の公式案内では、陸上競技場の個人利用はできません。',
    location: '12月3日 個人利用可能時間帯',
  },
  {
    date: '2026-12-04',
    url: 'https://www.se-sports.or.jp/news/23694/',
    hash: '48c5cce86c12fc04e3e55a120909c290690c4b38010d017ad33432d5d656fe3c',
    condition: '当日の公式案内では、陸上競技場の個人利用はできません。',
    location: '12月4日 個人利用可能時間帯',
  },
  {
    date: '2026-12-05',
    url: 'https://www.se-sports.or.jp/news/23729/',
    hash: '04808a589619443456ecdfe67ee0a425a4dd901ecadac8fbe778571be1331a62',
    condition: '当日の公式案内では、陸上競技場の個人利用はできません。',
    location: '12月5日 個人利用可能時間帯',
  },
  {
    date: '2026-12-23',
    url: 'https://www.se-sports.or.jp/news/23962/',
    hash: 'a730a0282a7f110e1a770c0ebe7380292ab9e774c693a0bf5ff6ddd44b835a77',
    condition: '当日の公式案内では、陸上競技場の個人利用はできません。',
    location: '12月23日 個人利用可能時間帯',
  },
];

export function reviewedSetagayaReading(packet: AiPacket) {
  if (
    packet.key !== 'setagaya' ||
    packet.trackId !== 'setagaya-general-sports-track' ||
    packet.landingPageUrl !== landing ||
    packet.dates.length !== 1
  ) return null;
  const date = packet.dates[0];
  const reviewed = reviewedNotices.find((item) => item.date === date);
  if (!reviewed) return null;
  const notice = packet.sources.find((source) => source.url === reviewed.url);
  if (notice?.kind !== 'text' || notice.hash !== reviewed.hash || digest(notice.content) !== reviewed.hash) return null;

  const row: AiRow = {
    id: `setagaya-${date}`,
    date,
    status: 'unavailable',
    periods: [],
    conditions: [reviewed.condition],
    evidence: [{
      source: notice.name,
      location: reviewed.location,
      quote_or_symbol: '上記以外の室場および時間帯は個人利用はできません。',
    }],
    unknown_reason: null,
  };
  return { rows: new Map([[date, row]]), key: `reviewed-setagaya-${date.replaceAll('-', '')}-${reviewed.hash}`, cacheHit: true, usage: null };
}
