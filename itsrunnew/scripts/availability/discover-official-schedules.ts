// Review aid only. Never follow a new link or publish an unreviewed calendar.
import { links, images } from './ai-source-utils';
import { indexes, known } from './schedule-indexes';
import { createSourceFetch } from './source-fetch';
import { assertOfficialPageAvailable } from './source-availability';

const request = createSourceFetch();
for (const index of indexes) {
  try {
    const response = await request(index, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw Error();
    const html = (await response.text()).replace(/<!--[\s\S]*?-->/g, '');
    assertOfficialPageAvailable(html);
    const found = new Map<string, string>();
    for (const { label, url } of [...links(html, index), ...images(html, index)]) {
      const link = new URL(url);
      if (link.origin !== new URL(index).origin || link.username || link.password || known.has(url)) continue;
      if (!/個人|陸上|利用予定|共用|予定表|\.pdf$/i.test(label + link.pathname)) continue;
      const query = /^\?no=\d+$/.test(link.search) ? link.search : '';
      found.set(link.origin + link.pathname + query, label.replace(/\s+/g, ' ').slice(0, 80));
    }
    console.log(JSON.stringify({ index, candidates: [...found] }));
  } catch {
    console.error('Official index unavailable', index);
    process.exitCode = 1;
  }
}
