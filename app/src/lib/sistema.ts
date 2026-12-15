// Sistema: versión de la app, espacio en disco (FR-039) y tamaño de lo que se sube (FR-046).
import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { carpetaDatos } from "./base";
import { rutaEnDatos } from "./brutos";
import { registrarError } from "./registro";
import { ahoraIso } from "./fechas";

export const AVISO_POCO_DISCO_BYTES = 10 * 1024 ** 3; // decisión mía: la especificación no fija el umbral de «poco disco»
export const AVISO_ARCHIVO_GRANDE_BYTES = 5 * 1024 ** 3; // FR-046

let medidorLibre: () => number = () => {
  const dir = fs.existsSync(carpetaDatos()) ? carpetaDatos() : path.dirname(carpetaDatos());
  const s = fs.statfsSync(dir);
  return Number(s.bavail) * Number(s.bsize);
};

/** Bytes libres en el disco donde viven los datos. */
export function espacioLibre(): number {
  return medidorLibre();
}

/** Solo para pruebas. */
export function fijarEspacioLibre(f: (() => number) | null): void {
  medidorLibre = f ?? (() => {
    const s = fs.statfsSync(fs.existsSync(carpetaDatos()) ? carpetaDatos() : path.dirname(carpetaDatos()));
    return Number(s.bavail) * Number(s.bsize);
  });
}

/** Tamaño de una carpeta sin seguir enlaces simbólicos. */
export function tamanoCarpeta(ruta: string): number {
  let total = 0;
  let entradas: fs.Dirent[];
  try {
    entradas = fs.readdirSync(ruta, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const e of entradas) {
    const completa = path.join(ruta, e.name);
    try {
      if (e.isSymbolicLink()) continue;
      total += e.isDirectory() ? tamanoCarpeta(completa) : fs.lstatSync(completa).size;
    } catch {
      /* desapareció mientras se medía */
    }
  }
  return total;
}

export function versionDeLaApp(): string {
  try {
    return (JSON.parse(fs.readFileSync(path.join(process.cwd(), "package.json"), "utf8")) as { version?: string }).version ?? "desconocida";
  } catch {
    return "desconocida";
  }
}

export interface Disco {
  carpeta: string;
  libre_bytes: number;
  usado_por_la_app_bytes: number;
  carpetas: { nombre: string; bytes: number }[];
  aviso: string | null;
}

export function estadoDisco(): Disco {
  const carpeta = carpetaDatos();
  const hijos = fs.existsSync(carpeta) ? fs.readdirSync(carpeta, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.isSymbolicLink()) : [];
  const carpetas = hijos.map((e) => ({ nombre: e.name, bytes: tamanoCarpeta(path.join(carpeta, e.name)) })).sort((a, b) => b.bytes - a.bytes);
  const libre = espacioLibre();
  return {
    carpeta,
    libre_bytes: libre,
    usado_por_la_app_bytes: tamanoCarpeta(carpeta),
    carpetas,
    aviso: libre < AVISO_POCO_DISCO_BYTES ? `Queda poco espacio en el disco (${(libre / 1024 ** 3).toFixed(1)} GB libres). Libera espacio o mueve la carpeta de datos a otro disco.` : null,
  };
}

// ── B7 · regla 21: limpiar lo publicado (FR-039) ──────────────────────────────────────────────────────────────

export interface ArchivoLimpiable {
  version_id: string;
  ruta: string;
  bytes: number;
}

/**
 * Versiones no borradas con archivo dentro de datos/, con al menos una publicación `publicada` y ninguna `pendiente`.
 * No borra nada.
 */
export function archivosLimpiables(db: Database.Database, marca_id: string): ArchivoLimpiable[] {
  const filas = db
    .prepare(
      `SELECT v.id, v.ruta FROM version v
        WHERE v.marca_id = ? AND v.eliminado_en IS NULL AND v.ruta IS NOT NULL
          AND EXISTS (SELECT 1 FROM publicacion p WHERE p.version_id = v.id AND p.estado = 'publicada' AND p.eliminado_en IS NULL)
          AND NOT EXISTS (SELECT 1 FROM publicacion p WHERE p.version_id = v.id AND p.estado = 'pendiente' AND p.eliminado_en IS NULL)
        ORDER BY v.creado_en, v.id`,
    )
    .all(marca_id) as { id: string; ruta: string }[];
  const fuera: ArchivoLimpiable[] = [];
  for (const f of filas) {
    const absoluta = rutaEnDatos(f.ruta);
    if (!absoluta) continue;
    let bytes = 0;
    try {
      bytes = fs.statSync(absoluta).size;
    } catch {
      /* ya no está: se limpia igual (solo se marca la versión) */
    }
    fuera.push({ version_id: f.id, ruta: f.ruta, bytes });
  }
  return fuera;
}

export function describirLimpieza(archivos: ArchivoLimpiable[]): string {
  if (archivos.length === 0) return "No hay vídeos ya publicados que limpiar.";
  const mb = archivos.reduce((s, a) => s + a.bytes, 0) / 1024 ** 2;
  const n = archivos.length === 1 ? "1 vídeo ya publicado" : `${archivos.length} vídeos ya publicados`;
  return `Se borrarán ${n} (${mb.toFixed(1)} MB). Sus métricas y los ganadores se conservan, pero esas versiones no se podrán volver a publicar. Los brutos y los clips no se tocan.`;
}

/** Borra los archivos de las versiones que siguen siendo limpiables y las marca como borradas. */
export function limpiarPublicado(
  db: Database.Database,
  ids: { marca_id: string; persona_id: string },
  version_ids: string[],
): { borrados: number; liberados_bytes: number } {
  const pedidas = new Set(version_ids);
  let borrados = 0;
  let liberados = 0;
  for (const a of archivosLimpiables(db, ids.marca_id)) {
    if (!pedidas.has(a.version_id)) continue;
    const absoluta = rutaEnDatos(a.ruta)!;
    let bytes = 0;
    try {
      bytes = fs.statSync(absoluta).size;
      fs.rmSync(absoluta);
    } catch {
      registrarError(db, { ...ids, sitio: "sistema.limpiar", texto: `El archivo de la versión ${a.version_id} ya no estaba (${a.ruta}); se marca como limpiada.` });
      bytes = 0;
    }
    const ahora = ahoraIso();
    db.prepare("UPDATE version SET eliminado_en = ?, actualizado_en = ? WHERE id = ?").run(ahora, ahora, a.version_id);
    borrados += 1;
    liberados += bytes;
  }
  return { borrados, liberados_bytes: liberados };
}
