// central/scripts/candado.sh: dos llamadas a la vez se ejecutan una detrás de otra (no necesita Supabase).
import { describe, it, expect, beforeEach } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SCRIPT = path.resolve(__dirname, '../scripts/candado.sh');
let dir: string;
let candado: string;
// Candado propio de la prueba: no es el de los agentes (así se puede correr dentro de su candado).
const entorno = () => ({ ...process.env, MCLIPS_CANDADO: candado, MCLIPS_CANDADO_DENTRO: '', MCLIPS_CANDADO_ESPERA: '20' });

function lanzar(nombre: string, segundos: number): Promise<number> {
  const marca = path.join(dir, 'log');
  const cmd = `echo "${nombre} empieza" >> ${marca}; sleep ${segundos}; echo "${nombre} acaba" >> ${marca}`;
  return new Promise((ok) => spawn('bash', [SCRIPT, 'bash', '-c', cmd], { env: entorno() }).on('exit', (c) => ok(c ?? -1)));
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'candado-'));
  candado = path.join(dir, 'lock');
});

describe('candado.sh', () => {
  it('dos a la vez van en fila, sin solaparse, y el candado queda libre', async () => {
    const codigos = await Promise.all([lanzar('A', 1), lanzar('B', 1)]);
    expect(codigos).toEqual([0, 0]);
    const log = fs.readFileSync(path.join(dir, 'log'), 'utf8').trim().split('\n');
    expect(log).toHaveLength(4);
    // El que empieza primero acaba antes de que el otro empiece.
    expect(log[1]).toBe(log[0].replace('empieza', 'acaba'));
    expect(fs.existsSync(candado)).toBe(false);
  });

  it('devuelve el código del comando y suelta el candado aunque falle', () => {
    const r = spawnSync('bash', [SCRIPT, 'bash', '-c', 'exit 3'], { env: entorno() });
    expect(r.status).toBe(3);
    expect(fs.existsSync(candado)).toBe(false);
  });

  it('si el dueño murió sin soltarlo, lo toma', () => {
    fs.mkdirSync(candado);
    fs.writeFileSync(path.join(candado, 'pid'), '999999');
    const r = spawnSync('bash', [SCRIPT, 'true'], { env: entorno() });
    expect(r.status).toBe(0);
  });

  it('dentro de otro candado no espera (reentrante)', () => {
    fs.mkdirSync(candado);
    fs.writeFileSync(path.join(candado, 'pid'), String(process.pid));
    const r = spawnSync('bash', [SCRIPT, 'true'], { env: { ...entorno(), MCLIPS_CANDADO_DENTRO: '1' } });
    expect(r.status).toBe(0);
  });

  it('sin turno en el tiempo de espera → 75', () => {
    fs.mkdirSync(candado);
    fs.writeFileSync(path.join(candado, 'pid'), String(process.pid));
    const r = spawnSync('bash', [SCRIPT, 'true'], { env: { ...entorno(), MCLIPS_CANDADO_ESPERA: '1' } });
    expect(r.status).toBe(75);
  });
});
