// A8 (segunda revisión, noche 11→12 dic): mclips nunca repite la clave en sus errores, ni en texto ni con --json.
// La clave se arma al vuelo para que cli/pruebas/sin-claves no la tome por una clave escrita en el repositorio.
import { describe, expect, it } from 'vitest';
import { ejecutarCli } from '../src/cli.ts';
import { apiFalsa, ENTORNO } from './api-falsa.ts';

const CLAVE = 'mclips_' + 'Zx9'.repeat(14);

async function correr(argv: string[]) {
  const f = apiFalsa();
  let salida = '';
  let errores = '';
  const codigo = await ejecutarCli(argv, { env: ENTORNO, fetch: f.fetch, salida: (t) => (salida += t), error: (t) => (errores += t) });
  return { codigo, salida, errores };
}

describe('mclips · la clave no sale en los errores', () => {
  const casos: [string, string[]][] = [
    ['--clave=<clave> (forma que mclips no lee): «Opción desconocida»', ['marca', 'ver', `--clave=${CLAVE}`]],
    ['la clave suelta, como argumento de más: «Sobra»', ['marca', 'ver', CLAVE]],
    ['un comando desconocido con la clave: «No conozco»', [`--clave=${CLAVE}`, 'nada']],
  ];
  for (const [nombre, argv] of casos) {
    for (const json of [false, true]) {
      it(`${nombre}${json ? ' (--json)' : ''}`, async () => {
        const r = await correr(json ? ['--json', ...argv] : argv);
        expect(r.codigo).not.toBe(0);
        expect(r.errores.length).toBeGreaterThan(0);
        expect(r.errores).not.toContain(CLAVE);
        expect(r.salida).not.toContain(CLAVE);
      });
    }
  }
});
