// The web build needs Skia's WebAssembly file next to index.html. It is 8 MB and
// already in node_modules, so it is copied at build time instead of committed.
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const from = join(dirname(require.resolve('canvaskit-wasm/package.json')), 'bin/full/canvaskit.wasm');
mkdirSync('public', { recursive: true });
copyFileSync(from, 'public/canvaskit.wasm');
console.log('copied canvaskit.wasm');
