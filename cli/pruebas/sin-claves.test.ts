// Criterio de aceptación: ningún archivo del repositorio contiene algo con forma de clave.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const PATRONES: [string, RegExp][] = [
  ['clave tipo sk-', /\bsk[-_](live_|test_|proj-|ant-)?[A-Za-z0-9]{20,}/],
  ['AWS', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub', /\bgh[pousr]_[A-Za-z0-9]{30,}/],
  ['Slack', /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ['clave privada', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['Bearer escrito a mano', /Bearer [A-Za-z0-9._~+/-]{24,}/],
  ['x-api-key escrita a mano', /x-api-key["']?\s*[:=]\s*["'][A-Za-z0-9._-]{16,}["']/i],
  ['variable de clave con valor', /(ZERNIO|SCRAPECREATORS|ELEVENLABS|HEYGEN|ANTHROPIC|OPENAI)_API_KEY\s*=\s*["']?[A-Za-z0-9._-]{12,}/],
];

describe('Sin claves en el repositorio', () => {
  it('los patrones sí detectan claves (muestras armadas al vuelo para no dejarlas escritas)', () => {
    const x = 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4';
    const muestras = ['sk' + '-proj-' + x, 'AK' + 'IA' + 'ABCDEFGHIJKLMNOP', 'gh' + 'p_' + x + x, 'Bear' + 'er ' + x, 'ZERNIO' + '_API_KEY=' + x];
    for (const m of muestras) expect(PATRONES.some(([, re]) => re.test(m)), m).toBe(true);
  });

  it('ningún archivo versionado (ni pendiente de versionar) tiene forma de clave', () => {
    const archivos = execFileSync('git', ['-C', RAIZ, 'ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
      .split('\n')
      .filter((f) => f && !f.endsWith('package-lock.json') && !/\.(png|jpe?g|gif|mp4|mov|db|ico|woff2?)$/i.test(f));
    expect(archivos.length).toBeGreaterThan(10);
    const hallazgos: string[] = [];
    for (const f of archivos) {
      let texto: string;
      try {
        texto = readFileSync(path.join(RAIZ, f), 'utf8');
      } catch {
        continue;
      }
      for (const [nombre, re] of PATRONES) if (re.test(texto)) hallazgos.push(`${f}: ${nombre}`);
    }
    expect(hallazgos).toEqual([]);
  });
});
