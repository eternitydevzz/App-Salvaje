// Puente entre los errores de los clientes externos y la API local: mensaje en español, error en Logs y sin claves.
import type Database from "better-sqlite3";
import { ErrorApiLocal } from "./api";
import { registrarError } from "./registro";
import { ErrorIntegracion } from "@/integraciones/comun/http";

export async function conIntegracion<T>(db: Database.Database, ids: { marca_id: string; persona_id: string }, sitio: string, tarea: () => Promise<T>): Promise<T> {
  try {
    return await tarea();
  } catch (e) {
    if (e instanceof ErrorIntegracion) {
      registrarError(db, { ...ids, sitio, texto: `${e.codigo}${e.status ? ` (${e.status})` : ""}: ${e.detalle ?? e.message}` });
      throw new ErrorApiLocal(e.codigo, e.message, e.codigo === "sin_clave" ? 400 : e.codigo === "sin_conexion" ? 503 : 502); // regla 22: sin red → 503
    }
    throw e;
  }
}
