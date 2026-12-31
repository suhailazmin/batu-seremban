import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// The physics engine comes with its WebAssembly file packed into the script as text, which is a third bigger.
// The published game loads the file itself instead. The dev server keeps the packed one.
const unpackPhysics = {
  name: 'unpack-physics',
  apply: 'build',
  transform(code, id) {
    if (!id.endsWith('rapier3d-compat/dist/rapier.mjs')) return;
    const packed = /\w+\.toByteArray\("[A-Za-z0-9+/=]{20000,}"\)\.buffer/;
    if (!packed.test(code)) this.error('Rapier has changed how it packs its WebAssembly file. Update or remove unpackPhysics.');
    return { code: `import wasmUrl from './rapier_wasm3d_bg.wasm?url';\n${code.replace(packed, 'new URL(wasmUrl, import.meta.url)')}`, map: null };
  },
};

// Publishes src/sw.js, which saves the game for playing offline, with the list of files to save.
const saveOffline = {
  name: 'save-offline',
  apply: 'build',
  generateBundle: {
    order: 'post', // once index.html is ready too
    handler(_, bundle) {
      const page = bundle['index.html']?.source;
      const main = Object.values(bundle).find((file) => file.isEntry)?.fileName;
      if (!page || !main) this.error('Cannot list the files to save for offline play.');
      const files = [main, ...Object.keys(bundle).filter((name) => name !== main && name !== 'index.html')];
      const code = readFileSync(new URL('src/sw.js', import.meta.url), 'utf8');
      // The names of the files change with what is in them, so this changes with every new version.
      const version = createHash('sha256').update(page).update(code).update(files.join()).digest('hex').slice(0, 10);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const VERSION = '${version}';\nconst FILES = ${JSON.stringify(files)};\n${code}` });
    },
  },
};

// Relative paths, so the game also works from a subfolder like name.github.io/batu-seremban/
export default defineConfig({ base: './', plugins: [unpackPhysics, saveOffline] });
