// Ayudas comunes de las pruebas: base en memoria con las migraciones reales y clave maestra de prueba.
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import { randomBytes } from "node:crypto";
import type Database from "better-sqlite3";
import { abrirBase, fijarBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { fijarProveedorClave } from "@/lib/cifrado";
import { olvidarSesiones } from "@/lib/sesion";
import { reiniciarCola } from "@/lib/cola";
import { reiniciarIntentos } from "@/lib/intentos";

export const CARPETA_MIGRACIONES = path.resolve(__dirname, "../../migraciones");

export function baseDePrueba(): Database.Database {
  const db = abrirBase(":memory:");
  aplicarMigraciones(db, CARPETA_MIGRACIONES);
  return db;
}

/** Prepara una app limpia: base en memoria, carpeta de datos temporal y clave maestra aleatoria (solo en memoria). */
export function prepararApp(): { db: Database.Database; datos: string } {
  const db = baseDePrueba();
  fijarBase(db);
  const datos = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-prueba-"));
  process.env.MCLIPS_DATOS = datos;
  const clave = randomBytes(32);
  fijarProveedorClave(() => clave);
  olvidarSesiones();
  reiniciarCola();
  reiniciarIntentos();
  return { db, datos };
}

export function peticion(
  metodo: string,
  ruta: string,
  opciones: { cuerpo?: unknown; cookie?: string } = {},
): Request {
  const cabeceras: Record<string, string> = {};
  if (opciones.cuerpo !== undefined) cabeceras["content-type"] = "application/json";
  if (opciones.cookie) cabeceras["cookie"] = opciones.cookie;
  return new Request(`http://127.0.0.1:3000${ruta}`, {
    method: metodo,
    headers: cabeceras,
    body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
  });
}

/** Saca «mclips_sesion=...» de la cabecera Set-Cookie para reutilizarla. */
export function cookieDe(respuesta: Response): string {
  const valor = respuesta.headers.get("set-cookie") ?? "";
  return valor.split(";")[0];
}

export function params<T extends Record<string, string>>(valores: T): { params: Promise<T> } {
  return { params: Promise.resolve(valores) };
}
