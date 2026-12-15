// Claves locales de mclips y del MCP. La clave se muestra una sola vez; en la base solo su SHA-256 (`huella`).
import { createHash, randomBytes } from "node:crypto";
import type Database from "better-sqlite3";
import { nuevoId } from "./ulid";
import { ahoraIso } from "./fechas";

export interface ClaveCliPublica {
  id: string;
  nombre: string;
  rol: string;
  creado_en: string;
  ultimo_uso: string | null;
  anulada_en: string | null;
}

export function huellaClave(clave: string): string {
  return createHash("sha256").update(clave).digest("hex");
}

const COLUMNAS = "id, nombre, rol, creado_en, ultimo_uso, anulada_en";

export function crearClaveCli(
  db: Database.Database,
  ids: { marca_id: string; persona_id: string },
  nombre: string,
): { clave: string; clave_cli: ClaveCliPublica } {
  const clave = `mclips_${randomBytes(32).toString("base64url")}`;
  const id = nuevoId();
  const ahora = ahoraIso();
  db.prepare(
    `INSERT INTO clave_cli (id, marca_id, persona_id, huella, nombre, rol, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'super_admin', ?, ?)`,
  ).run(id, ids.marca_id, ids.persona_id, huellaClave(clave), nombre, ahora, ahora);
  return { clave, clave_cli: db.prepare(`SELECT ${COLUMNAS} FROM clave_cli WHERE id = ?`).get(id) as ClaveCliPublica };
}

export function listarClavesCli(db: Database.Database, marca_id: string): ClaveCliPublica[] {
  return db.prepare(`SELECT ${COLUMNAS} FROM clave_cli WHERE marca_id = ? AND eliminado_en IS NULL ORDER BY id DESC`).all(marca_id) as ClaveCliPublica[];
}

export function anularClaveCli(db: Database.Database, marca_id: string, id: string): ClaveCliPublica | null {
  const ahora = ahoraIso();
  const r = db
    .prepare("UPDATE clave_cli SET anulada_en = COALESCE(anulada_en, ?), actualizado_en = ? WHERE id = ? AND marca_id = ? AND eliminado_en IS NULL")
    .run(ahora, ahora, id, marca_id);
  if (r.changes === 0) return null;
  return db.prepare(`SELECT ${COLUMNAS} FROM clave_cli WHERE id = ?`).get(id) as ClaveCliPublica;
}

/** Busca una clave en uso (no anulada) y anota su último uso. */
export function usarClaveCli(
  db: Database.Database,
  clave: string,
): { id: string; marca_id: string; persona_id: string; rol: string } | null {
  const f = db
    .prepare("SELECT id, marca_id, persona_id, rol FROM clave_cli WHERE huella = ? AND anulada_en IS NULL AND eliminado_en IS NULL")
    .get(huellaClave(clave)) as { id: string; marca_id: string; persona_id: string; rol: string } | undefined;
  if (!f) return null;
  db.prepare("UPDATE clave_cli SET ultimo_uso = ? WHERE id = ?").run(ahoraIso(), f.id);
  return f;
}
