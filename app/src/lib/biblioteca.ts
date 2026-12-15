// Biblioteca de estructuras y guiones guardados (contracts/api-local.md, regla 27; FR-014). Solo lectura.
import type Database from "better-sqlite3";
import { ErrorApiLocal } from "./api";
import type { PasoEstructura } from "./guiones";

export interface EstructuraGuardada { id: string; video_competencia_id: string | null; nombre: string; pasos: PasoEstructura[]; creado_en: string }
export interface GuionGuardado { id: string; estructura_id: string | null; tema: string; texto: string; version: number; creado_en: string }

/** Las estructuras no borradas de la marca, de la más reciente a la más antigua. */
export function listarEstructuras(db: Database.Database, marcaId: string): EstructuraGuardada[] {
  const filas = db
    .prepare("SELECT id, video_competencia_id, nombre, pasos_json, creado_en FROM estructura WHERE marca_id = ? AND eliminado_en IS NULL ORDER BY creado_en DESC, id DESC")
    .all(marcaId) as { id: string; video_competencia_id: string | null; nombre: string; pasos_json: string; creado_en: string }[];
  return filas.map((f) => ({ id: f.id, video_competencia_id: f.video_competencia_id, nombre: f.nombre, pasos: leerPasos(f.pasos_json), creado_en: f.creado_en }));
}

function leerPasos(json: string): PasoEstructura[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/**
 * Lee el filtro `estructura_id` de la consulta: ausente → null (todos); vacío o repetido → 400.
 */
export function filtroEstructura(url: URL): string | null {
  const valores = url.searchParams.getAll("estructura_id");
  if (valores.length === 0) return null;
  if (valores.length > 1 || !valores[0].trim()) throw new ErrorApiLocal("datos_invalidos", "estructura_id debe ser un único id no vacío.", 400, { mensaje_en: "estructura_id must be a single, non-empty id.", campo: "estructura_id" });
  return valores[0].trim();
}

/** Los guiones no borrados de la marca (de una estructura si se pide), del más reciente al más antiguo. */
export function listarGuiones(db: Database.Database, marcaId: string, estructuraId: string | null): GuionGuardado[] {
  const base = "SELECT id, estructura_id, tema, texto, version, creado_en FROM guion WHERE marca_id = ? AND eliminado_en IS NULL";
  const orden = " ORDER BY creado_en DESC, id DESC";
  return (
    estructuraId === null ? db.prepare(base + orden).all(marcaId) : db.prepare(base + " AND estructura_id = ?" + orden).all(marcaId, estructuraId)
  ) as GuionGuardado[];
}
