// Keeps the game on the phone, so it opens without internet. The browser runs this file apart from the game.
// vite.config.js puts two lines above this one in the published build: VERSION, and FILES with the main script first.
/* global VERSION, FILES */
const OURS = 'batu-seremban-'; // other sites on the same address may keep things too, so only touch our own
const CACHE = OURS + VERSION;
const PAGE = new URL('./', self.location.href).href;
const KEPT = new Set(FILES.map((file) => new URL(file, PAGE).href));
const PATIENCE = 3000; // milliseconds to wait for a slow connection before opening the saved page

async function keep() {
  const page = await fetch(PAGE, { cache: 'reload' });
  // Just after publishing, an old page can still arrive with the new files. Stop then: the browser tries again on a later visit.
  if (!page.ok || !(await page.clone().text()).includes(FILES[0])) throw new Error('The page does not match its files yet');
  const cache = await caches.open(CACHE);
  await cache.addAll([...KEPT]);
  await cache.put(PAGE, page);
}
async function tidy() {
  const names = await caches.keys();
  await Promise.all(names.filter((name) => name.startsWith(OURS) && name !== CACHE).map((name) => caches.delete(name)));
}
const saved = (address) => caches.match(address, { cacheName: CACHE, ignoreVary: true });

// The newest page if it comes in time, so players online always get updates. Otherwise the saved one.
async function openPage(request) {
  const fresh = fetch(request).then((response) => {
    if (response.ok || response.type === 'opaqueredirect') return response;
    throw new Error(`Status ${response.status}`);
  });
  const tooSlow = new Promise((_, stop) => { setTimeout(stop, PATIENCE); });
  try {
    return await Promise.race([fresh, tooSlow]);
  } catch {
    return (await saved(PAGE)) ?? fresh;
  }
}
// These never change: a new version has new names.
const openFile = async (request) => (await saved(request.url)) ?? fetch(request);

self.addEventListener('install', (event) => event.waitUntil(keep()));
// This waits until no page uses the version before it, so a game being played never loses its files.
self.addEventListener('activate', (event) => event.waitUntil(tidy()));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const address = request.url.split(/[?#]/)[0]; // a link to beat a friend has ?beat= at the end
  if (request.mode === 'navigate') {
    if (address === PAGE || address === `${PAGE}index.html`) event.respondWith(openPage(request));
  } else if (KEPT.has(request.url)) event.respondWith(openFile(request));
});
