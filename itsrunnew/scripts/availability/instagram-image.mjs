export async function downloadImage(url) {
  const { hostname, protocol } = new URL(url);
  if (protocol !== 'https:' || !/\.(cdninstagram\.com|fbcdn\.net)$/.test(hostname)) {
    throw new Error('Unsupported Instagram image host');
  }
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) })
    .catch(() => { throw new Error('Instagram image request failed'); });
  const mediaType = response.headers.get('content-type')?.split(';')[0];
  const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mediaType];
  if (!response.ok || !extension) throw new Error('Instagram did not return a supported image');
  const maxBytes = 12 * 1024 * 1024;
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > maxBytes) throw new Error('Instagram image exceeds the capture size limit');
    chunks.push(chunk);
  }
  if (!length) throw new Error('Instagram returned an empty image');
  const bytes = Buffer.concat(chunks);
  return { bytes, extension };
}

export function visiblePostImage({ previous, selector }) {
  for (const image of document.querySelectorAll(selector)) {
    if (!image.complete || image.naturalWidth < 350 || image.naturalHeight < 250 || image.currentSrc === previous) continue;
    const rect = image.getBoundingClientRect();
    if (rect.width < 200 || rect.height < 160) continue;
    const centerX = rect.x + rect.width / 2;
    if (centerX < 0 || centerX >= innerWidth) continue;
    let parent = image.parentElement;
    while (parent) {
      if (['hidden', 'clip', 'auto', 'scroll'].includes(getComputedStyle(parent).overflowX)) {
        const bounds = parent.getBoundingClientRect();
        if (centerX < bounds.left || centerX >= bounds.right) break;
      }
      parent = parent.parentElement;
    }
    if (!parent) return {
      url: image.currentSrc,
      bounds: { x: rect.x, y: rect.y, width: rect.width, height: rect.height, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
    };
  }
  return null;
}
