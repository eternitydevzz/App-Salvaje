// Arnés CLI ↔ app real (`npm run arnes`): la app compilada con todo simulado (sin internet, sin llavero, sin créditos)
// y el CLI de verdad contra ella, para ver de punta a punta lo que dicen los contratos.
// Arranca la app con el mismo arnés que las pruebas de contrato (pruebas/arnes-app.ts): next start en 127.0.0.1, datos en
// una carpeta temporal y puerto MCLIPS_ARNES_PUERTO + 2 (o uno libre). Necesita la app compilada (npx next build en app/).
import { mkdirSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { arrancarApp, DESPLAZAMIENTO_CONTRATO, motivoSinApp, type AppArrancada } from '../pruebas/arnes-app.ts';

let app: AppArrancada;
let cookie = '';
let clave = '';

async function api(metodo: string, ruta: string, cuerpo?: unknown) {
  const r = await app.pedir(metodo, ruta, cuerpo, { cookie });
  return { status: r.status, json: r.datos };
}

function mclips(args: string[], env: Record<string, string> = {}) {
  const r = app.mclips(['--json', ...args], env);
  let json: any = null;
  try {
    json = JSON.parse(r.salida);
  } catch {
    /* no era JSON */
  }
  return { codigo: r.codigo, salida: r.salida, error: r.errores, json };
}

beforeAll(async () => {
  const motivo = motivoSinApp();
  if (motivo) throw new Error(`El arnés necesita la app lista: ${motivo}`);
  app = await arrancarApp(DESPLAZAMIENTO_CONTRATO.arnes);
  cookie = app.cookie;
  if (!app.clave) throw new Error('La app no creó la clave de CLI (POST /api/claves-cli)');
  clave = app.clave;
});

afterAll(() => app?.parar());

describe('CLI contra la app real', () => {
  it('lee la marca con la clave y rechaza una clave falsa', () => {
    const ok = mclips(['marca', 'ver']);
    expect(ok.codigo).toBe(0);
    expect(ok.json.nombre).toBe('Maestria');
    const mala = mclips(['marca', 'ver'], { MCLIPS_CLAVE: 'mclips_inventada_0123456789ABCDEFGHIJKLMNOPQRSTUV' });
    expect(mala.codigo).not.toBe(0);
    expect(mala.salida + mala.error).toMatch(/clave/i);
  });

  it('las listas llegan envueltas y las rutas de otras áreas existen', async () => {
    expect((await api('GET', '/api/conexiones')).json.conexiones.length).toBeGreaterThan(0);
    expect((await api('GET', '/api/trabajos')).json).toEqual({ trabajos: [] });
  });

  it('publicar va en dos pasos: sin token no publica; con la vista previa y su token publica una vez', async () => {
    const cuentaId = (await api('POST', '/api/cuentas', { red: 'instagram', usuario: 'prueba_arnes', zernio_cuenta_id: 'ZID1' })).json.cuenta.id;
    const ids = (await api('GET', '/api/marca')).json;
    const personaId = (await api('GET', '/api/sesion')).json.persona.id;
    // Se siembra la versión directamente en la base: aún no hay ruta para crearla desde el CLI.
    mkdirSync(path.join(app.datos, 'versiones'), { recursive: true });
    writeFileSync(path.join(app.datos, 'versiones', 'v1.mp4'), 'video de prueba');
    const db = new DatabaseSync(path.join(app.datos, 'maestria.db'));
    db.exec('PRAGMA busy_timeout = 5000');
    const ahora = new Date().toISOString();
    const fila = (tabla: string, cols: string, vals: string[]) =>
      db.prepare(`INSERT INTO ${tabla} (${cols}) VALUES (${vals.map(() => '?').join(',')})`).run(...vals);
    const A = 'AAAAAAAAAAAAAAAAAAAAAAAAA';
    fila('bruto', 'id,marca_id,persona_id,origen,creado_en,actualizado_en', [A + '1', ids.id, personaId, 'archivo', ahora, ahora]);
    db.prepare('INSERT INTO clip (id,marca_id,persona_id,bruto_id,inicio_s,fin_s,creado_en,actualizado_en) VALUES (?,?,?,?,0,30,?,?)').run(A + '2', ids.id, personaId, A + '1', ahora, ahora);
    fila('version', 'id,marca_id,persona_id,clip_id,formato,descripcion,huella_dhash,ruta,limpio,creado_en,actualizado_en', [A + '3', ids.id, personaId, A + '2', 'vertical_completo', 'Gancho de prueba', 'h1', 'versiones/v1.mp4', '1', ahora, ahora]);
    db.close();

    const sinToken = mclips(['publicar']);
    expect(sinToken.codigo).not.toBe(0);
    const falso = mclips(['publicar', '--confirmar', 'conf_inventado']);
    expect(falso.codigo).not.toBe(0);

    const previa = mclips(['publicar', '--vista-previa', '--cuenta', cuentaId, '--version', A + '3']);
    expect(previa.codigo, previa.error).toBe(0);
    expect(previa.json.token_confirmacion).toMatch(/^conf_/);
    expect(previa.json.que_pasara).toContain('@prueba_arnes');

    const publicada = mclips(['publicar', '--confirmar', previa.json.token_confirmacion]);
    expect(publicada.codigo, publicada.error).toBe(0);
    expect(publicada.json.publicacion.estado).toBe('publicada');

    const otraVez = mclips(['publicar', '--confirmar', previa.json.token_confirmacion]);
    expect(otraVez.codigo).not.toBe(0);
  });

  it('todo lo hecho con el CLI queda en Logs como «claude_cli», sin claves ni tokens', () => {
    const lista = mclips(['actividad']).json.actividad as { quien: string; tipo: string }[];
    const tipos = lista.filter((a) => a.quien === 'claude_cli').map((a) => a.tipo);
    expect(tipos).toContain('publicacion.vista_previa');
    expect(tipos).toContain('publicacion.publicar');
    const crudo = JSON.stringify(lista);
    expect(crudo).not.toContain(clave);
    expect(crudo).not.toMatch(/conf_[A-Za-z0-9_-]{20,}/);
  });
});
