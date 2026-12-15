// Metas del mes (diseño 2026-12-14-metas): leer y guardar las metas de la marca (tabla objetivo_mensual, migración 0017).
import type Database from "better-sqlite3";
import { ErrorApiLocal } from "./api";
import { nuevoId } from "./ulid";
import { METRICAS_META, type MetricaMeta, type Metas } from "./metas-calculos";

/** Tope de cada meta (las cantidades, enteras). */
const TOPES: Record<MetricaMeta, number> = { vistas: 1_000_000_000, interacciones: 1_000_000_000, engagement: 1, publicadas: 1000 };

function invalido(mensaje: string, mensaje_en: string, campo: string): never {
  throw new ErrorApiLocal("datos_invalidos", mensaje, 400, { mensaje_en, campo });
}

export function leerMetas(db: Database.Database, marca_id: string): Metas {
  const metas: Metas = { vistas: null, interacciones: null, engagement: null, publicadas: null };
  const filas = db.prepare("SELECT metrica, objetivo FROM objetivo_mensual WHERE marca_id = ? AND eliminado_en IS NULL").all(marca_id) as { metrica: MetricaMeta; objetivo: number }[];
  for (const f of filas) metas[f.metrica] = f.objetivo;
  return metas;
}

function validar(campo: string, valor: unknown): number | null {
  if (!(METRICAS_META as readonly string[]).includes(campo)) {
    invalido(`«${campo}» no es una meta: vistas, interacciones, engagement o publicadas.`, `"${campo}" is not a goal: vistas, interacciones, engagement or publicadas.`, campo);
  }
  if (valor === null) return null;
  const m = campo as MetricaMeta;
  if (m === "engagement") {
    if (typeof valor !== "number" || !Number.isFinite(valor) || valor <= 0 || valor > 1) {
      invalido("La meta de engagement va de más de 0 % a 100 %.", "The engagement goal goes from more than 0% to 100%.", campo);
    }
  } else if (!Number.isInteger(valor) || (valor as number) < 1 || (valor as number) > TOPES[m]) {
    const tope = (local: string) => TOPES[m].toLocaleString(local, { useGrouping: "always" } as Intl.NumberFormatOptions); // «1.000», no «1000»
    invalido(`La meta debe ser un número entero de 1 a ${tope("es-ES")}.`, `The goal must be a whole number from 1 to ${tope("en-US")}.`, campo);
  }
  return valor as number;
}

/** Valida todo antes de guardar nada; null quita la meta. Solo toca las claves enviadas. */
export function guardarMetas(db: Database.Database, quien: { marca_id: string; persona_id: string }, cambios: Record<string, unknown>): Metas {
  const validos = Object.entries(cambios).map(([campo, valor]) => [campo, validar(campo, valor)] as const);
  const ahora = new Date().toISOString();
  db.transaction(() => {
    for (const [metrica, valor] of validos) {
      if (valor === null) {
        db.prepare("UPDATE objetivo_mensual SET eliminado_en = ?, actualizado_en = ? WHERE marca_id = ? AND metrica = ? AND eliminado_en IS NULL").run(ahora, ahora, quien.marca_id, metrica);
      } else {
        db.prepare(
          `INSERT INTO objetivo_mensual (id, marca_id, persona_id, metrica, objetivo, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (marca_id, metrica) DO UPDATE SET objetivo = excluded.objetivo, persona_id = excluded.persona_id,
             actualizado_en = excluded.actualizado_en, eliminado_en = NULL`,
        ).run(nuevoId(), quien.marca_id, quien.persona_id, metrica, valor, ahora, ahora);
      }
    }
  })();
  return leerMetas(db, quien.marca_id);
}
