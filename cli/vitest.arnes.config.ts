import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

// `npm run arnes` (desde cli/): arranca la app de verdad y prueba el CLI contra ella. Tarda unos segundos, por eso no está en `npm test`.
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export default defineConfig({
  root: raiz,
  test: { include: ['cli/arnes/**/*.test.ts'], testTimeout: 60_000, hookTimeout: 90_000 },
});
