import { expect, it, vi } from 'vitest';
import { xImages } from './x-image.mjs';
import { downloadImage } from './instagram-image.mjs';

it('keeps X slide order and removes duplicate renditions without dropping other slides', () => {
  const base = 'https://pbs.twimg.com/media/';
  expect(xImages([base + 'a?name=small', base + 'b?name=large', base + 'a?name=medium']))
    .toEqual([base + 'a?name=large', base + 'b?name=large']);
  expect(() => xImages(['https://example.com/media/photo'])).toThrow();
});

it('accepts only direct Instagram media responses and preserves bytes', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(new Response('abc', { headers: { 'Content-Type': 'image/jpeg' } }))
    .mockResolvedValueOnce(new Response('login'));
  vi.stubGlobal('fetch', fetch);
  try {
    await expect(downloadImage('https://example.com/a')).rejects.toThrow();
    const url = 'https://x.cdninstagram.com/a';
    const image = await downloadImage(url);
    expect(image.extension).toBe('jpg');
    expect(image.bytes.toString()).toBe('abc');
    await expect(downloadImage(url)).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
