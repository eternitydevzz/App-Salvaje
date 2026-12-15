import { defineConfig } from 'vitest/config';

// Las pruebas hablan con el Supabase local (supabase start) y comparten su base:
// en serie, un archivo detrás de otro.
export default defineConfig({
  test: {
    include: ['pruebas/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
