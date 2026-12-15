// Cuentas sociales propias (las que publican por Zernio). En la v1 solo Instagram.
import type Database from "better-sqlite3";
import { ErrorApiLocal } from "./api";
import { nuevoId } from "./ulid";
import { ahoraIso } from "./fechas";
import { existeUbicacion } from "./ubicaciones";

export interface CuentaPublica {
  id: string;
  red: "instagram";
  usuario: string;
  zernio_cuenta_id: string | null;
  estado: "activa" | "pausada" | "desconectada";
  /** Su ubicación propia; null = usa la de la marca (regla 20). */
  ubicacion_id: string | null;
}

const COLUMNAS = "id, red, usuario, zernio_cuenta_id, estado, ubicacion_id";

export function listarCuentas(db: Database.Database, marca_id: string): CuentaPublica[] {
  return db.prepare(`SELECT ${COLUMNAS} FROM cuenta_social WHERE marca_id = ? AND eliminado_en IS NULL ORDER BY id`).all(marca_id) as CuentaPublica[];
}

export function crearCuenta(db: Database.Database, ids: { marca_id: string; persona_id: string }, datos: Record<string, unknown>): CuentaPublica {
  if (datos.red !== "instagram") throw new ErrorApiLocal("datos_invalidos", "En esta versión solo se puede conectar Instagram.", 400, { mensaje_en: "In this version only Instagram can be connected.", campo: "red" });
  const usuario = typeof datos.usuario === "string" ? datos.usuario.trim().replace(/^@/, "").toLowerCase() : "";
  if (!/^[a-z0-9._]{1,30}$/.test(usuario)) throw new ErrorApiLocal("datos_invalidos", "Escribe el usuario de Instagram (letras, números, punto o guion bajo).", 400, {
    mensaje_en: "Type the Instagram username (letters, numbers, dot or underscore).",
    campo: "usuario",
  });
  const zernio = datos.zernio_cuenta_id;
  if (zernio !== undefined && zernio !== null && (typeof zernio !== "string" || !zernio.trim() || zernio.length > 100)) {
    throw new ErrorApiLocal("datos_invalidos", "El identificador de la cuenta en Zernio no es válido.", 400, { mensaje_en: "The account ID in Zernio is not valid.", campo: "zernio_cuenta_id" });
  }
  const repetida = db.prepare("SELECT 1 FROM cuenta_social WHERE marca_id = ? AND red = 'instagram' AND usuario = ? AND eliminado_en IS NULL").get(ids.marca_id, usuario);
  if (repetida) throw new ErrorApiLocal("ya_existe", `@${usuario} ya está añadida.`, 409);
  const id = nuevoId();
  const ahora = ahoraIso();
  db.prepare(
    `INSERT INTO cuenta_social (id, marca_id, persona_id, red, usuario, zernio_cuenta_id, creado_en, actualizado_en) VALUES (?, ?, ?, 'instagram', ?, ?, ?, ?)`,
  ).run(id, ids.marca_id, ids.persona_id, usuario, typeof zernio === "string" ? zernio.trim() : null, ahora, ahora);
  return db.prepare(`SELECT ${COLUMNAS} FROM cuenta_social WHERE id = ?`).get(id) as CuentaPublica;
}

/** Regla 20: `{ ubicacion_id: "<id>" | null }`. */
export function cambiarUbicacionCuenta(db: Database.Database, marca_id: string, id: string, datos: Record<string, unknown>): CuentaPublica {
  if (!db.prepare("SELECT 1 FROM cuenta_social WHERE id = ? AND marca_id = ? AND eliminado_en IS NULL").get(id, marca_id)) {
    throw new ErrorApiLocal("no_encontrado", "No existe esa cuenta.", 404);
  }
  const u = datos.ubicacion_id;
  if (!("ubicacion_id" in datos) || (u !== null && !existeUbicacion(db, u))) {
    throw new ErrorApiLocal("datos_invalidos", "Elige una ubicación que exista, o null para usar la de la marca.", 400, {
      mensaje_en: "Choose a location that exists, or null to use the brand's one.",
      campo: "ubicacion_id",
    });
  }
  db.prepare("UPDATE cuenta_social SET ubicacion_id = ?, actualizado_en = ? WHERE id = ?").run(u, ahoraIso(), id);
  return db.prepare(`SELECT ${COLUMNAS} FROM cuenta_social WHERE id = ?`).get(id) as CuentaPublica;
}
