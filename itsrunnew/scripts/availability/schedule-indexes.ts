import sources from './official-sources.json';
export const indexes = new Set([
  'https://sakai-espa.com/topics/kanaoka/kyouyou.files/sheet001.htm',
  'https://www.cue-net.or.jp/kouen/kasiwa/',
  'https://toyokawa-sports.net/important/',
  'https://shisetsu.mizuno.jp/m-7507-0001/news',
  'https://mizuho-loop.jp/news/',
  'https://mihama-sportspark.aichi.jp/',
  'https://www.hama-midorinokyokai.or.jp/park/mitsuzawa/event/',
  'https://playground.suita-shisetsu.com/news/',
  'https://www.ryuhoku-sf.jp/news/index.php',
  'https://kouen-kyougijyou.kosi-kanri.com/',
  'https://spo.katsushika-web.net/info/',
  'https://shisetsu.mizuno.jp/m-7202/news',
  'https://shisetsu.mizuno.jp/m-7103/news',
]);
export const known = new Set<string>();
for (const source of Object.values(sources)) {
  if ('url' in source) known.add(source.url);
  if ('landing' in source) {
    indexes.add(source.landing);
    known.add(source.landing);
  }
}
