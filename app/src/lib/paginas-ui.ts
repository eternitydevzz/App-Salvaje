// FR-043 (regla 46, fase C): lógica pura de las páginas oficiales en Versiones. Sin navegador, para probarla en node.

/** Una página tal como la da GET /api/clips/:id/paginas. */
export interface PaginaVista {
  id: string;
  nombre: string;
  url: string;
  frase: string;
  captura: boolean;
  contradice: boolean | null;
  explicacion: string | null;
}

/** Qué página va en cada hueco del estilo; "" o ausente = la captura del propio estilo. */
export type EleccionHuecos = Record<string, string>;

/** Cuerpo de POST /api/clips/:id/editar: `paginas` solo con huecos del estilo y páginas que tienen captura; sin nada, no va. */
export function cuerpoEditar(estilo_id: string, eleccion: EleccionHuecos, huecos: string[], paginas: PaginaVista[]): { estilo_id: string; paginas?: Record<string, string> } {
  const elegidas: Record<string, string> = {};
  for (const hueco of huecos) {
    const pid = eleccion[hueco];
    if (pid && paginas.some((p) => p.id === pid && p.captura)) elegidas[hueco] = pid;
  }
  return Object.keys(elegidas).length ? { estilo_id, paginas: elegidas } : { estilo_id };
}

/** Las páginas que contradicen lo dicho en el vídeo (null = sin comprobar, no cuenta). */
export function contradicciones(paginas: PaginaVista[]): PaginaVista[] {
  return paginas.filter((p) => p.contradice === true);
}

export function estadoPagina(p: PaginaVista): { clave: "pag.contradice" | "pag.coincide" | "pag.sin_comprobar"; clase: "mal" | "ok" | "gris" } {
  if (p.contradice === true) return { clave: "pag.contradice", clase: "mal" };
  if (p.contradice === false) return { clave: "pag.coincide", clase: "ok" };
  return { clave: "pag.sin_comprobar", clase: "gris" };
}

/** URL de la captura; `version` (buscado_en) cambia con cada búsqueda, así no se ve una captura vieja. */
export function urlCaptura(clipId: string, pid: string, version: string | null): string {
  return `/api/clips/${encodeURIComponent(clipId)}/paginas/${encodeURIComponent(pid)}/captura?v=${encodeURIComponent(version ?? "")}`;
}

export function claveAvisoContradiccion(n: number): "pag.aviso_una" | "pag.aviso_varias" {
  return n === 1 ? "pag.aviso_una" : "pag.aviso_varias";
}
