// F7 (V2-FR-060): el menú de estilos. Solo salen los validados cuya carpeta pasa el validador (un estilo roto no aparece),
// cada uno con su carpeta del menú. Lo usan GET /api/estilos/carpetas y la pantalla Estilos en modo central.
import type Database from "better-sqlite3";
import { rutaEnDatos } from "./brutos";
import { validarCarpetaEstilo } from "./estilos-validador";

export interface EstiloDelMenu {
  id: string;
  nombre: string;
  motor: string;
  carpeta_menu: string;
  origen: "local" | "central";
  publicado_id: string | null;
  publicado_version: number | null;
}

/** Estilos de la marca que se pueden usar: validados, vivos y con la carpeta en regla. */
export function estilosDelMenu(db: Database.Database, marca_id: string): EstiloDelMenu[] {
  const filas = db
    .prepare(
      "SELECT id, nombre, motor, carpeta, carpeta_menu, origen, publicado_id, publicado_version FROM estilo WHERE marca_id = ? AND estado = 'validado' AND eliminado_en IS NULL ORDER BY nombre COLLATE NOCASE, id",
    )
    .all(marca_id) as (EstiloDelMenu & { carpeta: string })[];
  return filas.filter((f) => validarCarpetaEstilo(rutaEnDatos(f.carpeta), { motor: f.motor }).ok).map(({ carpeta: _c, ...resto }) => resto);
}

/** Estilos validados que no salen en el menú porque su carpeta no pasa el validador, con el primer motivo. */
export function estilosRotos(db: Database.Database, marca_id: string): { id: string; nombre: string; motivo: string }[] {
  const filas = db.prepare("SELECT id, nombre, motor, carpeta FROM estilo WHERE marca_id = ? AND estado = 'validado' AND eliminado_en IS NULL").all(marca_id) as {
    id: string;
    nombre: string;
    motor: string;
    carpeta: string;
  }[];
  const rotos: { id: string; nombre: string; motivo: string }[] = [];
  for (const f of filas) {
    const v = validarCarpetaEstilo(rutaEnDatos(f.carpeta), { motor: f.motor });
    if (!v.ok) rotos.push({ id: f.id, nombre: f.nombre, motivo: v.motivos[0] });
  }
  return rotos;
}
