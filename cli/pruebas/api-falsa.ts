// API local de mentira para las pruebas del CLI y del MCP: nunca abre un puerto ni sale a la red.
// Apunta cada llamada y responde según la ruta.

export interface LlamadaApi {
  metodo: string;
  ruta: string;
  query: Record<string, string>;
  cabeceras: Record<string, string>;
  /** JSON ya leído; en un multipart, el FormData tal cual; sin cuerpo, null. */
  cuerpo: unknown;
}

export function apiFalsa(responder: (l: LlamadaApi) => { status?: number; cuerpo: unknown } = () => ({ cuerpo: { ok: true } })) {
  const llamadas: LlamadaApi[] = [];
  const fetch = async (entrada: string, init: RequestInit = {}): Promise<Response> => {
    const u = new URL(entrada);
    const cabeceras: Record<string, string> = {};
    new Headers(init.headers).forEach((v, k) => (cabeceras[k] = v));
    const l: LlamadaApi = {
      metodo: (init.method ?? 'GET').toUpperCase(),
      ruta: u.pathname,
      query: Object.fromEntries(u.searchParams),
      cabeceras,
      cuerpo: typeof init.body === 'string' ? JSON.parse(init.body) : init.body instanceof FormData ? init.body : null,
    };
    llamadas.push(l);
    const r = responder(l);
    return new Response(JSON.stringify(r.cuerpo), { status: r.status ?? 200, headers: { 'content-type': 'application/json' } });
  };
  return { fetch, llamadas };
}

/** Clave local de mentira: solo para comprobar que viaja en la cabecera y no se imprime. */
export const CLAVE_PRUEBA = 'mclips-clave-de-prueba-no-real';
export const ENTORNO = { MCLIPS_CLAVE: CLAVE_PRUEBA, MCLIPS_URL: 'http://127.0.0.1:4317' };
