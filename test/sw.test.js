import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const code = readFileSync(new URL('../src/sw.js', import.meta.url), 'utf8');
const PAGE = 'https://example.com/game/';
const html = (main) => new Response(`<script src="./${main}"></script>`);

// Runs sw.js with a pretend browser around it. network: answers a request, or throws when offline.
function start({ version = 'new', stores = new Map(), network }) {
  const listeners = {};
  const find = (name, key) => stores.get(name)?.get(key)?.clone();
  const context = {
    VERSION: version, FILES: ['assets/main-1.js', 'assets/stone.wasm'], URL, Set, Promise, Error,
    setTimeout: (run) => setTimeout(run, 20), // does not really wait 3 seconds
    self: { location: { href: `${PAGE}sw.js` }, addEventListener: (type, run) => { listeners[type] = run; } },
    fetch: async (request) => network(request.url ?? request),
    caches: {
      keys: async () => [...stores.keys()],
      delete: async (name) => stores.delete(name),
      match: async (key, { cacheName }) => find(cacheName, key),
      async open(name) {
        if (!stores.has(name)) stores.set(name, new Map());
        const store = stores.get(name);
        return {
          put: async (key, value) => { store.set(key, value); },
          addAll: async (keys) => { for (const key of keys) store.set(key, await network(key)); },
        };
      },
    },
  };
  vm.runInNewContext(code, context);
  const wait = (type) => new Promise((done, fail) => { listeners[type]({ waitUntil: (work) => work.then(done, fail) }); });
  return {
    stores,
    install: () => wait('install'),
    activate: () => wait('activate'),
    // What the page gets back, or undefined if sw.js leaves the request alone.
    async ask(url, mode = 'no-cors', method = 'GET') {
      let answer;
      listeners.fetch({ request: { url, mode, method }, respondWith: (work) => { answer = work; } });
      return (await answer)?.text();
    },
  };
}
const online = (url) => (url.split('?')[0] === PAGE ? html('assets/main-1.js') : new Response(`file ${url}`));
const offline = () => { throw new TypeError('offline'); };
async function installed(network) {
  const { stores, install } = start({ network: online });
  await install();
  return start({ stores, network });
}

test('the game opens offline, from a link to beat a friend too', async () => {
  const { ask } = await installed(offline);
  for (const url of [PAGE, `${PAGE}index.html`, `${PAGE}?beat=slow-14`]) assert.match(await ask(url, 'navigate'), /main-1/);
  assert.equal(await ask(`${PAGE}assets/stone.wasm`), `file ${PAGE}assets/stone.wasm`);
});

test('players online get the newest page', async () => {
  const { ask } = await installed(() => html('assets/main-2.js'));
  assert.match(await ask(PAGE, 'navigate'), /main-2/);
});

test('a very slow or broken answer opens the saved page', async () => {
  const slow = await installed(() => new Promise(() => {}));
  assert.match(await slow.ask(PAGE, 'navigate'), /main-1/);
  const broken = await installed(() => new Response('oops', { status: 503 }));
  assert.match(await broken.ask(PAGE, 'navigate'), /main-1/);
});

test('an old page is never saved with new files', async () => {
  const { stores, install } = start({ network: (url) => (url === PAGE ? html('assets/main-0.js') : online(url)) });
  await assert.rejects(install());
  assert.equal(stores.get('batu-seremban-new')?.has(PAGE) ?? false, false);
});

test('a new version removes the old one, and nothing from other sites', async () => {
  const stores = new Map([['batu-seremban-old', new Map()], ['another-game', new Map()]]);
  const { install, activate } = start({ stores, network: online });
  await install();
  assert.ok(stores.has('batu-seremban-old'), 'the old version stays while it may be in use');
  await activate();
  assert.deepEqual([...stores.keys()].sort(), ['another-game', 'batu-seremban-new']);
});

test('everything else is left alone', async () => {
  const { ask } = await installed(offline);
  assert.equal(await ask(`${PAGE}preview.jpg`, 'navigate'), undefined);
  assert.equal(await ask('https://example.com/other/', 'navigate'), undefined);
  assert.equal(await ask(`${PAGE}assets/unknown.js`), undefined);
  assert.equal(await ask(PAGE, 'navigate', 'POST'), undefined);
});
