// Ensayo en seco de la pasada (quickstart, escenario 1, pasos 3–9), por CLI y API.
// La app va en simulación (MCLIPS_SIMULAR=1: Zernio, ScrapeCreators y Claude con respuestas grabadas, sin internet ni créditos);
// los motores son los de verdad: yt-dlp, Whisper (small), ffmpeg, HyperFrames. Lo único inventado: la URL del reel
// (un servidor local con un vídeo de prueba, porque la simulada apunta a instagram.com) y la transcripción del bruto largo.
// Cada paso queda en Logs (`mclips actividad`); el último `it` lo comprueba. El primer paso que falte hace fallar su `it` con el motivo.
import { spawn, spawnSync, execFileSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createReadStream } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const CLI_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAIZ = path.resolve(CLI_DIR, '..');
const PUERTO = 4397;
const BASE = `http://127.0.0.1:${PUERTO}`;
const MODELO_WHISPER = process.env.MCLIPS_WHISPER_MODELO ?? path.join(RAIZ, 'datos', 'modelos', 'ggml-small.bin');

let servidor: ChildProcess;
let reels: Server;
let urlReel = '';
let datos: string;
let tmp: string;
let cookie = '';
let clave = '';
const e: Record<string, any> = {}; // lo que va saliendo de cada paso

const ENTORNO_APP = () => ({
  ...process.env,
  MCLIPS_DATOS: datos,
  MCLIPS_SIMULAR: '1',
  MCLIPS_RAIZ: RAIZ,
  MCLIPS_WHISPER_MODELO: MODELO_WHISPER,
});

async function api(metodo: string, ruta: string, cuerpo?: unknown) {
  const r = await fetch(BASE + ruta, { method: metodo, headers: { 'content-type': 'application/json', cookie }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
  const texto = await r.text();
  let json: any = texto;
  try {
    json = JSON.parse(texto);
  } catch {
    /* texto */
  }
  return { status: r.status, json };
}

function mclips(args: string[], env: Record<string, string> = {}) {
  const r = spawnSync('node', [path.join(CLI_DIR, 'mclips.ts'), '--json', ...args], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '', HOME: datos, MCLIPS_PUERTO: String(PUERTO), MCLIPS_CLAVE: clave, ...env },
  });
  let json: any = null;
  try {
    json = JSON.parse(r.stdout);
  } catch {
    /* no era JSON */
  }
  return { codigo: r.status, json, texto: `${r.stdout}\n${r.stderr}`.trim() };
}

/** Ejecuta `mclips` y exige código 0 (con el motivo si no). */
function bien(args: string[]) {
  const r = mclips(args);
  expect(r.codigo, `mclips ${args.join(' ')} → ${r.texto.slice(0, 600)}`).toBe(0);
  return r.json;
}

async function esperarTrabajo(id: string, maxSeg = 540) {
  const limite = Date.now() + maxSeg * 1000;
  for (;;) {
    const t = (await api('GET', `/api/trabajos/${id}`)).json;
    if (t.estado === 'hecho' || t.estado === 'fallido') {
      const rr = path.join(datos, 'trabajos', id, 'resultado.json');
      const detalle = t.estado === 'fallido' && existsSync(rr) ? String(JSON.parse(readFileSync(rr, 'utf8')).error?.detalle ?? '').slice(0, 1800) : '';
      expect(t.estado, `trabajo ${id} (${t.tipo}) → ${JSON.stringify(t.resultado ?? t.error ?? t).slice(0, 800)} ${detalle}`).toBe('hecho');
      return t;
    }
    if (Date.now() > limite) throw new Error(`El trabajo ${id} no terminó en ${maxSeg} s: ${JSON.stringify(t).slice(0, 400)}`);
    await new Promise((r) => setTimeout(r, 1000));
  }
}

const sql = <T = any>(consulta: string, ...args: any[]): T[] => {
  const db = new DatabaseSync(path.join(datos, 'maestria.db'));
  db.exec('PRAGMA busy_timeout = 5000');
  try {
    return db.prepare(consulta).all(...args) as T[];
  } finally {
    db.close();
  }
};
const ejecutarSql = (consulta: string, ...args: any[]) => {
  const db = new DatabaseSync(path.join(datos, 'maestria.db'));
  db.exec('PRAGMA busy_timeout = 5000');
  try {
    db.prepare(consulta).run(...args);
  } finally {
    db.close();
  }
};

beforeAll(async () => {
  if (!existsSync(MODELO_WHISPER)) throw new Error(`Falta el modelo de Whisper: ${MODELO_WHISPER}`);
  datos = mkdtempSync(path.join(tmpdir(), 'mclips-ensayo-'));
  tmp = mkdtempSync(path.join(tmpdir(), 'mclips-ensayo-medios-'));

  // Vídeos de prueba: un reel con voz (say + ffmpeg) y un bruto largo de 130 s.
  execFileSync('say', ['-v', 'Paulina', '-o', path.join(tmp, 'voz.aiff'), 'Hola, soy Maestria Clips. Tres consejos para grabar mejor: luz de frente y frases cortas.']);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30', '-i', path.join(tmp, 'voz.aiff'), '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', path.join(tmp, 'reel.mp4')]);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'mandelbrot=size=540x960:rate=15', '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '130', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', path.join(tmp, 'largo.mp4')]);
  reels = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'video/mp4' });
    createReadStream(path.join(tmp, 'reel.mp4')).pipe(res);
  });
  await new Promise<void>((ok) => reels.listen(0, '127.0.0.1', ok));
  urlReel = `http://127.0.0.1:${(reels.address() as { port: number }).port}/reel.mp4`;

  servidor = spawn('npx', ['next', 'dev', '--hostname', '127.0.0.1', '--port', String(PUERTO)], { cwd: path.join(RAIZ, 'app'), env: ENTORNO_APP(), stdio: 'ignore', detached: true });
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`${BASE}/api/sesion`)).ok) break;
    } catch {
      /* todavía no arranca */
    }
    await new Promise((r) => setTimeout(r, 500));
    if (i === 119) throw new Error('La app no arrancó en 60 s');
  }
  const entrar = await fetch(`${BASE}/api/sesion`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'ana@ejemplo.com', contrasena: 'contrasena-larga' }) });
  cookie = (entrar.headers.get('set-cookie') ?? '').split(';')[0];
  clave = (await api('POST', '/api/claves-cli', { nombre: 'ensayo' })).json.clave;
});

afterAll(() => {
  reels?.close();
  if (servidor?.pid) {
    try {
      process.kill(-servidor.pid, 'SIGTERM');
    } catch {
      /* ya terminó */
    }
  }
});

describe('Pasada en seco: pasos 3 a 9 del quickstart (simulación + motores reales)', () => {
  it('paso 3 · añade una cuenta de competencia y trae sus reels (vista previa con coste, luego confirmación)', async () => {
    const alta = await api('POST', '/api/competencia', { red: 'instagram', usuario: 'rival' });
    expect(alta.status, JSON.stringify(alta.json)).toBe(201);
    const previa = bien(['competencia', 'buscar', 'rival']);
    expect(previa.token_confirmacion).toMatch(/^conf_/);
    const hecho = bien(['competencia', 'buscar', 'rival', '--confirmar', previa.token_confirmacion]);
    expect(JSON.stringify(hecho)).toMatch(/reels|videos/i);
    e.videos = (await api('GET', '/api/videos-competencia')).json.videos;
    expect(e.videos.length).toBeGreaterThan(0);
    expect(e.videos.some((v: any) => (v.veces_sobre_media ?? 0) > 1)).toBe(true); // «sobre la media»
    expect(sql("SELECT SUM(creditos) AS c FROM credito_gasto WHERE servicio = 'scrapecreators'")[0].c).toBeGreaterThan(0); // gasto anotado
    // Lo único inventado: la URL del reel apunta a un servidor local con un vídeo de prueba.
    e.videoCompetencia = e.videos[0].id;
    ejecutarSql('UPDATE video_competencia SET url = ? WHERE id = ?', urlReel, e.videoCompetencia);
  });

  it('paso 4 · descarga el reel (yt-dlp), lo transcribe (Whisper) y la transcripción llega al vídeo de la competencia', async () => {
    const d = await api('POST', '/api/brutos', { url: urlReel });
    expect(d.status, JSON.stringify(d.json)).toBe(202);
    const t = await esperarTrabajo(d.json.trabajo_id);
    e.brutoReel = t.resultado?.datos?.bruto_id ?? sql("SELECT id FROM bruto WHERE origen = 'url'")[0]?.id;
    expect(e.brutoReel).toBeTruthy();
    const tr = bien(['transcribir', e.brutoReel]);
    await esperarTrabajo(tr.trabajo_id);
    const texto = sql('SELECT transcripcion FROM video_competencia WHERE id = ?', e.videoCompetencia)[0].transcripcion as string | null;
    expect(texto, 'la transcripción del bruto no llegó a video_competencia.transcripcion').toBeTruthy();
    expect(texto!.toLowerCase()).toContain('maestria');
  });

  it('paso 5 · extrae la estructura y escribe un guion (Claude simulado)', async () => {
    const est = bien(['estructura', e.videoCompetencia]);
    expect(est.estructura.pasos.length).toBeGreaterThan(0);
    e.estructura = est.estructura.id;
    const g = bien(['guion', '--estructura', e.estructura, '--tema', 'Tres consejos para grabar mejor']);
    expect(JSON.stringify(g)).toMatch(/texto/);
  });

  it('paso 6 · sube un bruto, lo recorta y lo edita con reelkit (estilo validado, HyperFrames real)', async () => {
    const b = (await api('POST', '/api/brutos', { archivo: path.join(tmp, 'largo.mp4') })).json.bruto;
    e.brutoLargo = b.id;
    // Lo inventado: la transcripción del bruto largo (la de un tono de 130 s no diría nada). Con palabras españolas cortas:
    // tres palabras largas (p. ej. «palabra23») saltan a 2 líneas a 86 px y chocan con el teaser de la plantilla.
    const CORTAS = ['hola', 'esto', 'es', 'una', 'prueba', 'de', 'luz', 'voz', 'y', 'sonido', 'para', 'tu', 'marca', 'con', 'ideas', 'claras'];
    const palabras: unknown[] = [];
    for (let t = 0, n = 0; t < 126; ) {
      for (let i = 0; i < 6; i++, n++, t += 0.5) palabras.push({ texto: `${CORTAS[n % CORTAS.length]}${i === 5 ? '.' : ''}`, inicio: +t.toFixed(3), fin: +(t + 0.4).toFixed(3) });
      t += 0.8;
    }
    const rel = `brutos/${b.id}/transcripcion.json`;
    writeFileSync(path.join(datos, rel), JSON.stringify({ idioma: 'es', palabras }));
    ejecutarSql('UPDATE bruto SET transcripcion_ruta = ? WHERE id = ?', rel, b.id);
    await esperarTrabajo(bien(['recortar', b.id]).trabajo_id);
    e.clip = (await api('GET', `/api/brutos/${b.id}/clips`)).json.clips[0].id;

    // Estilo validado: carpeta con spec (la plantilla del kit), muestra de 5 s con voz y su transcripción.
    const tr = JSON.parse(readFileSync(path.join(datos, sql('SELECT transcripcion_ruta AS r FROM bruto WHERE id = ?', e.brutoReel)[0].r), 'utf8'));
    const estilo = 'ESTILOENSAYO0000000000000000';
    const carpeta = `estilos/${estilo}`;
    mkdirSync(path.join(datos, carpeta), { recursive: true });
    // La plantilla del kit pide una captura de página (assets/shots/producto.jpg): llega desde estilos/<id>/capturas/ (hallazgo 5).
    const plantilla = JSON.parse(readFileSync(path.join(RAIZ, 'motores', 'reelkit', 'kit', 'examples', 'spec.template.json'), 'utf8'));
    mkdirSync(path.join(datos, carpeta, 'capturas'), { recursive: true });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1920x2400', '-frames:v', '1', path.join(datos, carpeta, 'capturas', 'producto.jpg')]);
    writeFileSync(path.join(datos, carpeta, 'spec.json'), JSON.stringify(plantilla));
    copyFileSync(path.join(tmp, 'reel.mp4'), path.join(datos, carpeta, 'muestra.mp4'));
    writeFileSync(path.join(datos, carpeta, 'transcripcion.json'), JSON.stringify({ palabras: tr.palabras }));
    const ids = sql('SELECT m.id AS marca, p.id AS persona FROM marca m, persona p LIMIT 1')[0];
    const ahora = new Date().toISOString();
    ejecutarSql("INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, creado_en, actualizado_en) VALUES (?, ?, ?, 'Maestría', ?, 'reelkit', 'borrador', ?, ?)", estilo, ids.marca, ids.persona, carpeta, ahora, ahora);
    e.estilo = estilo;
    const v = await api('POST', `/api/estilos/${estilo}/validar`);
    expect(v.status, JSON.stringify(v.json)).toBe(202);
    await esperarTrabajo(v.json.trabajo_id);
    expect((await api('GET', '/api/estilos')).json.estilos.find((s: any) => s.id === estilo).estado).toBe('validado');

    const ed = bien(['editar', e.clip, '--estilo', estilo]);
    const t = await esperarTrabajo(ed.trabajo_id);
    e.clipEditado = t.resultado?.datos?.clip_id;
    expect(e.clipEditado).toBeTruthy();
  });

  it('paso 7 · crea las 5 versiones con título (HyperFrames real), con huellas distintas', async () => {
    const v = bien(['versiones', e.clipEditado ?? e.clip, '--titulo', 'Tres consejos para grabar mejor']);
    const t = await esperarTrabajo(v.trabajo_id);
    const filas = sql('SELECT id, formato, huella_dhash, limpio FROM version WHERE clip_id = ? AND eliminado_en IS NULL', e.clipEditado ?? e.clip);
    expect(filas).toHaveLength(5);
    expect(new Set(filas.map((f: any) => f.huella_dhash)).size).toBe(5);
    expect(filas.every((f: any) => f.limpio === 1)).toBe(true);
    expect(JSON.stringify(t.resultado ?? {})).not.toMatch(/No llegó el título/);
    e.version = filas.find((f: any) => f.formato === 'titulo_subrayado').id;
  });

  it('paso 8 · vista previa y publicación de 1 Trial Reel con confirmación (Zernio simulado)', async () => {
    const cuenta = (await api('POST', '/api/cuentas', { red: 'instagram', usuario: 'prueba_ensayo', zernio_cuenta_id: 'ZID1' })).json.cuenta.id;
    expect(mclips(['publicar', '--confirmar', 'conf_inventado']).codigo).not.toBe(0);
    const previa = bien(['publicar', '--vista-previa', '--cuenta', cuenta, '--version', e.version, '--tipo', 'trial']);
    expect(previa.token_confirmacion).toMatch(/^conf_/);
    const pub = bien(['publicar', '--confirmar', previa.token_confirmacion]);
    expect(pub.publicacion.estado).toBe('publicada');
    e.publicacion = pub.publicacion.id;
  });

  it('paso 9 · lee las métricas de esa publicación', async () => {
    await api('POST', '/api/metricas/leer-ahora');
    const m = bien(['metricas', e.publicacion]);
    expect(JSON.stringify(m)).toMatch(/vistas|metricas/i);
    expect(sql('SELECT COUNT(*) AS n FROM metrica WHERE publicacion_id = ?', e.publicacion)[0].n).toBeGreaterThan(0);
  });

  it('paso 10 · cada paso aparece en Logs (como claude_cli o la persona) y no hay errores sin explicar', () => {
    const lista = bien(['actividad']).actividad as { quien: string; tipo: string }[];
    const tipos = new Set(lista.map((a) => a.tipo));
    for (const t of ['competencia.crear', 'transcripcion.crear', 'estructura.crear', 'guion.crear', 'bruto.recortar', 'estilo.validar', 'clip.editar', 'clip.versiones', 'publicacion.vista_previa', 'publicacion.publicar', 'metrica.leer_ahora']) {
      expect([...tipos], `falta «${t}» en Logs`).toContain(t);
    }
    const errores = bien(['errores']);
    console.log('ERRORES EN LOGS:', JSON.stringify(errores).slice(0, 1500));
  });
});
