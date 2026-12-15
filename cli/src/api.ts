// Conexión del CLI y del MCP con la API local (contracts/api-local.md). Sin lógica propia.
// - Solo habla con este equipo (127.0.0.1, localhost o ::1): la clave nunca sale a otra máquina.
// - Cada petición dice quién la hace (X-Mclips-Quien) para que la API la apunte en `actividad`.
// - La clave viaja solo en Authorization y nunca se imprime.

export type QuienCli = 'claude_cli' | 'claude_mcp';
type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** Puerto de la app aprobado por el orquestador (2026-12-08). */
export const PUERTO_POR_DEFECTO = 4317;

/** MCLIPS_URL manda; si no, 127.0.0.1 con MCLIPS_PUERTO (o 4317). */
export function urlPorDefecto(env: Record<string, string | undefined>): string {
  if (env.MCLIPS_URL) return env.MCLIPS_URL;
  const p = Number(env.MCLIPS_PUERTO);
  const puerto = Number.isInteger(p) && p > 0 && p < 65536 ? p : PUERTO_POR_DEFECTO;
  return `http://127.0.0.1:${puerto}`;
}

export class ErrorMclips extends Error {
  readonly codigo: string;
  /** Regla 41 de api-local.md: el campo que falla, si la app lo dice (datos_invalidos). */
  readonly campo?: string;
  /** H45: en `edicion_en_curso`, el trabajo de la edición que ya va (para seguirlo). */
  readonly trabajo_id?: string;
  /** Regla 54: detalles de los errores del chat y de los cambios de una edición (429 `tope_chat`, 422 `cambio_invalido`). */
  readonly tope?: number;
  readonly reinicia_en?: string;
  readonly motivos?: MotivoCambio[];
  /** Regla 56: en `marca_incompleta`, lo que le falta al kit de marca; en `ficha_con_fallos`, los avisos de la ficha. */
  readonly falta?: string[];
  readonly avisos_ficha?: string[];
  constructor(codigo: string, mensaje: string, campo?: string, trabajo_id?: string, extra: DetallesError = {}) {
    super(mensaje);
    this.name = 'ErrorMclips';
    this.codigo = codigo;
    if (campo) this.campo = campo;
    if (trabajo_id) this.trabajo_id = trabajo_id;
    if (extra.tope !== undefined) this.tope = extra.tope;
    if (extra.reinicia_en !== undefined) this.reinicia_en = extra.reinicia_en;
    if (extra.motivos !== undefined) this.motivos = extra.motivos;
    if (extra.falta !== undefined) this.falta = extra.falta;
    if (extra.avisos_ficha !== undefined) this.avisos_ficha = extra.avisos_ficha;
  }
}

/** Un motivo de 422 `cambio_invalido`: `indice` es el del cambio en la lista (0, 1…); −1 = el spec entero. */
export interface MotivoCambio {
  indice: number;
  motivo: string;
}
export interface DetallesError {
  tope?: number;
  reinicia_en?: string;
  motivos?: MotivoCambio[];
  falta?: string[];
  avisos_ficha?: string[];
}

/** Regla 54: los motivos de un 422 `cambio_invalido`, uno por línea («cambio 1» = el primero de la lista; −1 = el spec entero). */
export function lineasMotivos(err: ErrorMclips): string {
  if (!err.motivos?.length) return '';
  return err.motivos.map((m) => `\n  - ${m.indice < 0 ? 'en conjunto' : `cambio ${m.indice + 1}`}: ${m.motivo}`).join('');
}

/** Solo lo que tiene la forma de las reglas 54 y 56; lo demás se ignora. */
function detallesDe(e: Record<string, unknown>, tapar: (t: string) => string): DetallesError {
  const d: DetallesError = {};
  if (typeof e.tope === 'number' && Number.isFinite(e.tope)) d.tope = e.tope;
  if (typeof e.reinicia_en === 'string' && e.reinicia_en) d.reinicia_en = e.reinicia_en;
  if (Array.isArray(e.motivos)) {
    d.motivos = e.motivos
      .filter((m): m is MotivoCambio => !!m && typeof m === 'object' && typeof (m as MotivoCambio).indice === 'number' && typeof (m as MotivoCambio).motivo === 'string')
      .map((m) => ({ indice: m.indice, motivo: tapar(m.motivo) }));
  }
  for (const k of ['falta', 'avisos_ficha'] as const) {
    const v = e[k];
    if (Array.isArray(v)) d[k] = v.filter((x): x is string => typeof x === 'string').map(tapar);
  }
  return d;
}

const HOSTS_LOCALES = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** Informe 17, punto 5: una lectura (GET) se corta a los 30 s si la app no contesta; las rutas que encolan no tienen límite. */
export const TIEMPO_MAX_LECTURA_MS = 30_000;

const esCorte = (e: unknown) => e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');

export interface Api {
  /** `cuerpo` viaja como JSON; `formulario`, como multipart (lo arma fetch con su boundary). */
  llamar(
    metodo: 'GET' | 'POST' | 'PUT' | 'DELETE',
    ruta: string,
    opciones?: { cuerpo?: unknown; formulario?: FormData; query?: Record<string, string | undefined> },
  ): Promise<unknown>;
}

export function crearApi(o: { base: string; clave: string | undefined; quien: QuienCli; fetch?: Fetch; tiempoMaxLecturaMs?: number }): Api {
  const clave = o.clave?.trim();
  if (!clave) throw new ErrorMclips('sin_clave', 'Falta la clave de mclips. Créala en la app (Sistema → Claves de mclips y del MCP) y pásala en la variable MCLIPS_CLAVE.');
  let base: URL;
  try {
    base = new URL(o.base);
  } catch {
    throw new ErrorMclips('url_mala', `La dirección de la app no es válida: ${o.base}`);
  }
  if (!HOSTS_LOCALES.has(base.hostname) || !['http:', 'https:'].includes(base.protocol)) {
    throw new ErrorMclips('url_no_local', 'mclips solo habla con la app de este equipo (127.0.0.1, localhost o ::1).');
  }
  const f = o.fetch ?? (globalThis.fetch as Fetch);
  const tiempoMax = o.tiempoMaxLecturaMs ?? TIEMPO_MAX_LECTURA_MS;

  return {
    async llamar(metodo, ruta, op = {}) {
      if (!ruta.startsWith('/api/')) throw new ErrorMclips('ruta_mala', 'Ruta fuera de la API local.');
      const u = new URL(ruta, base);
      for (const [k, v] of Object.entries(op.query ?? {})) if (v !== undefined && v !== '') u.searchParams.set(k, v);
      const cabeceras: Record<string, string> = { Authorization: `Bearer ${clave}`, 'X-Mclips-Quien': o.quien, Accept: 'application/json' };
      let body: string | FormData | undefined;
      if (op.formulario !== undefined) body = op.formulario;
      else if (op.cuerpo !== undefined) {
        cabeceras['Content-Type'] = 'application/json';
        body = JSON.stringify(op.cuerpo);
      }
      const senal = metodo === 'GET' ? AbortSignal.timeout(tiempoMax) : undefined;
      const sinRespuesta = () =>
        new ErrorMclips('app_no_responde', `La app en ${base.origin} no respondió en ${Math.round(tiempoMax / 1000)} s. Revisa que no esté colgada y vuelve a intentarlo.`);
      let r: Response;
      try {
        r = await f(u.href, { method: metodo, headers: cabeceras, body, signal: senal });
      } catch (e) {
        if (senal?.aborted || esCorte(e)) throw sinRespuesta();
        throw new ErrorMclips('app_apagada', `No se pudo conectar con la app en ${base.origin}. ¿Está abierta?`);
      }
      let texto: string;
      try {
        texto = await r.text();
      } catch (e) {
        if (senal?.aborted || esCorte(e)) throw sinRespuesta();
        throw new ErrorMclips('app_cortada', `La app en ${base.origin} cortó la respuesta a medias. Vuelve a intentarlo; si se repite, reinicia la app.`);
      }
      let datos: unknown = null;
      try {
        datos = texto ? JSON.parse(texto) : null;
      } catch {
        datos = texto;
      }
      if (!r.ok) {
        const e = (datos as { error?: { codigo?: string; mensaje?: string; campo?: string; trabajo_id?: unknown } & Record<string, unknown> } | null)?.error;
        if (e?.mensaje) {
          const trabajo = typeof e.trabajo_id === 'string' ? e.trabajo_id : undefined;
          const tapar = (t: string) => t.split(clave).join('***');
          throw new ErrorMclips(e.codigo ?? 'error_app', tapar(e.mensaje), typeof e.campo === 'string' ? e.campo : undefined, trabajo, detallesDe(e, tapar));
        }
        // Sin el error en JSON: un 404 así es una ruta que esta app no tiene (la app es más vieja que mclips).
        if (r.status === 404) throw new ErrorMclips('ruta_no_existe', `La app respondió 404: no conoce esta petición. Puede que esté desactualizada; actualízala en Sistema y vuelve a intentarlo.`);
        throw new ErrorMclips('error_app', `La app respondió con un error (${r.status}).`);
      }
      return datos;
    },
  };
}
