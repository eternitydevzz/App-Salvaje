import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

// `npm run ensayo` (desde cli/): ensayo en seco de los pasos 3–9 del quickstart, por CLI y API, con la app en simulación y los motores reales.
// Tarda varios minutos (Whisper, HyperFrames, ffmpeg), por eso no está en `npm test` ni en `npm run arnes`.
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export default defineConfig({
  root: raiz,
  test: { include: ['cli/ensayo/**/*.test.ts'], testTimeout: 600_000, hookTimeout: 180_000, fileParallelism: false },
});
