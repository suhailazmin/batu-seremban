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

// Relative paths, so the game also works from a subfolder like name.github.io/batu-seremban/
export default defineConfig({ base: './', plugins: [unpackPhysics] });
