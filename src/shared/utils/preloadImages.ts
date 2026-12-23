/**
 * Downloads and decodes images ahead of time so a shop refresh never waits on the network.
 * Decoded Image objects are kept alive so the browser keeps them in its memory cache.
 */
const cache = new Map<string, Promise<void>>();
const keep: HTMLImageElement[] = [];

function load(url: string): Promise<void> {
  let p = cache.get(url);
  if (!p) {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    keep.push(img);
    p = img
      .decode()
      .catch(() => undefined) // broken image: the card falls back to its placeholder
      .then(() => undefined);
    cache.set(url, p);
  }
  return p;
}

/** Loads in the given order (8 at a time), so put the most needed images first. */
export function preloadImages(urls: Iterable<string | undefined>, onProgress?: (done: number, total: number, url?: string) => void): Promise<void> {
  const list = [...new Set([...urls].filter((u): u is string => !!u))];
  let done = 0;
  onProgress?.(0, list.length);
  // Limit concurrency a little so the first images arrive quickly.
  const queue = [...list];
  const worker = async () => {
    for (let u = queue.shift(); u; u = queue.shift()) {
      await load(u);
      onProgress?.(++done, list.length, u);
    }
  };
  return Promise.all(Array.from({ length: Math.min(8, list.length) }, worker)).then(() => undefined);
}
