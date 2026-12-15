// Solo para pruebas: un fetch que nunca sale a internet. Responde con respuestas grabadas
// y apunta cada llamada (método, URL, cabeceras, cuerpo) para poder comprobarla después.
import type { Grabada } from './http';

export interface LlamadaApuntada {
  metodo: string;
  url: URL;
  cabeceras: Record<string, string>;
  cuerpo: unknown;
}

export function fetchFalso(responder: (metodo: string, url: URL) => Grabada) {
  const llamadas: LlamadaApuntada[] = [];
  const fetch = async (entrada: string, init: RequestInit = {}): Promise<Response> => {
    const metodo = (init.method ?? 'GET').toUpperCase();
    const url = new URL(entrada);
    const cabeceras: Record<string, string> = {};
    new Headers(init.headers).forEach((v, k) => (cabeceras[k] = v));
    let cuerpo: unknown = init.body ?? null;
    if (typeof cuerpo === 'string') {
      try {
        cuerpo = JSON.parse(cuerpo);
      } catch {
        /* se queda como texto */
      }
    }
    llamadas.push({ metodo, url, cabeceras, cuerpo });
    const g = responder(metodo, url);
    const texto = g.cuerpo === null ? null : JSON.stringify(g.cuerpo);
    return new Response(texto, { status: g.status, headers: { 'content-type': 'application/json' } });
  };
  return { fetch, llamadas };
}
