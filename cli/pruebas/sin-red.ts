// Red de seguridad: si algún código intenta salir a internet durante las pruebas, falla en voz alta.
// Las pruebas que necesitan un fetch lo inyectan ellas mismas (respuestas grabadas).
import { beforeEach, vi } from 'vitest';

beforeEach(() => {
  vi.stubGlobal('fetch', () => {
    throw new Error('Prueba bloqueada: se intentó una llamada de red real (fetch global).');
  });
});
