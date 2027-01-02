// Keep a consistent rendition when Chrome changes viewport or pixel density.
// Never persist the delivery URL. Hash the actual response, even for known posts.
export function xImages(urls) {
  const result = new Set();
  for (const src of urls) {
    const url = new URL(src);
    if (url.origin !== 'https://pbs.twimg.com' || !url.pathname.startsWith('/media/')) throw Error('Unexpected X image');
    if (url.searchParams.has('name')) url.searchParams.set('name', 'large');
    result.add(url.href);
  }
  return [...result];
}
