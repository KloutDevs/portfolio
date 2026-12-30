import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';

const path = p => fileURLToPath(new URL(p, import.meta.url));
const engine = existsSync(path('../.sources/truco-engine/src/index.ts')) ? './src/scripts/games/engine.js' : './src/scripts/games/engine.stub.js';

export default defineConfig({
  devToolbar: { enabled: false },
  vite: {
    resolve: { alias: { '#trucardo': path(engine) } },
    // the game server runs apart in development
    server: { proxy: { '/ws': { target: 'ws://127.0.0.1:4790', ws: true } }, fs: { allow: ['..'] } },
  },
});
