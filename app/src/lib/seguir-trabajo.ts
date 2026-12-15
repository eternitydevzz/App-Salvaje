// Sigue un trabajo de la cola (GET /api/trabajos/:id) hasta que termina. Sin dependencias del navegador: `leer` se inyecta.
import type { EstadoTrabajo } from "@/contratos/tipos";

export interface TrabajoVisto {
  id: string;
  tipo: string;
  estado: EstadoTrabajo;
  /** 0–1 (GET /api/trabajos/:id lo devuelve). */
  progreso?: number;
  /** Paso en curso, si la respuesta lo trae. */
  paso?: string | null;
  /** Lo que devolvió el trabajo al terminar ({ error } si falló); null mientras no termina. */
  resultado: unknown;
}

export class ErrorSeguimiento extends Error {
  constructor(public codigo: string, mensaje: string) {
    super(mensaje);
  }
}

export interface OpcionesSeguir {
  leer: (id: string) => Promise<{ datos: TrabajoVisto; error?: undefined } | { datos?: undefined; error: { codigo: string; mensaje: string } }>;
  /** Milisegundos entre lecturas (por defecto 1000). */
  espera?: number;
  /** Sin límite por defecto: se sigue mientras el trabajo esté vivo (en_cola/en_curso). */
  maxIntentos?: number;
  alCambiar?: (t: TrabajoVisto) => void;
  senal?: AbortSignal;
}

export async function seguirTrabajo(id: string, o: OpcionesSeguir): Promise<TrabajoVisto> {
  const espera = o.espera ?? 1000;
  const maxIntentos = o.maxIntentos ?? Infinity;
  let anterior: string | null = null;
  for (let i = 0; i < maxIntentos; i++) {
    if (o.senal?.aborted) throw new ErrorSeguimiento("cancelado", "Seguimiento cancelado.");
    const r = await o.leer(id);
    if (r.error) throw new ErrorSeguimiento(r.error.codigo, r.error.mensaje);
    if (o.senal?.aborted) throw new ErrorSeguimiento("cancelado", "Seguimiento cancelado.");
    const huella = `${r.datos.estado}|${r.datos.progreso ?? ""}|${r.datos.paso ?? ""}`;
    if (huella !== anterior) {
      anterior = huella;
      o.alCambiar?.(r.datos);
    }
    if (r.datos.estado === "hecho" || r.datos.estado === "fallido") return r.datos;
    if (espera > 0) await new Promise((ok) => setTimeout(ok, espera));
  }
  throw new ErrorSeguimiento("tiempo_agotado", "El trabajo no terminó a tiempo.");
}
