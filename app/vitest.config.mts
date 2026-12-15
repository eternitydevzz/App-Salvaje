import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["pruebas/**/*.test.ts"],
    // Nunca se llama a servicios reales durante las pruebas.
    env: { MCLIPS_SIMULAR: "1" },
    // Con el Mac cargado (otras sesiones, renders; carga media de 90–150) los 5 s y 10 s de serie no llegan: scrypt, migraciones
    // y ffmpeg tardan varias veces más y los archivos fallaban por tiempo aunque a solas pasan. Solo cuenta cuando algo se cuelga.
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
