// C7 (regla 56, «Publicar»): lo que Publicar necesita de un carrusel. Lee la fila y los JPG cerrados; no escribe nada.
// Vive aparte de lib/carruseles.ts (pantalla y motor de Carruseles) para no mezclar las dos cosas.
import fs from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { ErrorApiLocal } from "./api";
import { carpetaDatos } from "./base";
import { MAXIMO_IMAGENES_CARRUSEL } from "@/integraciones/zernio/cliente";

/** Documentación de Zernio (14-dic): JPG o PNG de hasta 8 MB por imagen. Solo avisa en la vista previa. */
export const LIMITE_IMAGEN_BYTES = 8 * 1024 * 1024;

export interface CarruselParaPublicar {
  id: string;
  descripcion: string | null;
  /** Rutas absolutas de 1.jpg … N.jpg, en orden. */
  rutas: string[];
}

/** Carpeta con los JPG cerrados (1.jpg … N.jpg) que deja el motor `carrusel` al cerrar (diseño §2). */
export function carpetaSalidaCarrusel(marca_id: string, nombre: string): string {
  return path.join(path.resolve(carpetaDatos()), "carruseles", "perfiles", `m_${marca_id.toLowerCase()}`, "salida", nombre);
}

/**
 * El carrusel de la marca listo para publicar: existe (no borrado), está `cerrado`, tiene de 1 a 20 slides y están sus
 * JPG en disco. Si no, lanza el error de la regla 56 (con `mensaje_en`, regla 41).
 */
export function carruselParaPublicar(db: Database.Database, marca_id: string, carrusel_id: string): CarruselParaPublicar {
  const c = db
    .prepare("SELECT id, nombre, fase, descripcion, slides FROM carrusel WHERE id = ? AND marca_id = ? AND eliminado_en IS NULL")
    .get(carrusel_id, marca_id) as { id: string; nombre: string | null; fase: string; descripcion: string | null; slides: number } | undefined;
  if (!c) throw new ErrorApiLocal("no_encontrado", "No existe ese carrusel.", 404, { mensaje_en: "That carousel does not exist." });
  if (c.fase !== "cerrado") {
    throw new ErrorApiLocal("no_cerrado", "Este carrusel aún no está cerrado. Ciérralo en Carruseles antes de publicarlo.", 409, {
      mensaje_en: "This carousel is not closed yet. Close it in Carousels before publishing it.",
    });
  }
  if (c.slides > MAXIMO_IMAGENES_CARRUSEL) {
    throw new ErrorApiLocal("datos_invalidos", `Este carrusel tiene ${c.slides} imágenes e Instagram admite como máximo ${MAXIMO_IMAGENES_CARRUSEL}.`, 400, {
      mensaje_en: `This carousel has ${c.slides} images and Instagram accepts at most ${MAXIMO_IMAGENES_CARRUSEL}.`,
      campo: "carrusel_id",
    });
  }
  const carpeta = c.nombre ? carpetaSalidaCarrusel(marca_id, c.nombre) : null;
  const rutas = carpeta ? Array.from({ length: c.slides }, (_, i) => path.join(carpeta, `${i + 1}.jpg`)) : [];
  if (!rutas.length || !rutas.every((r) => fs.existsSync(r) && fs.statSync(r).isFile())) {
    throw new ErrorApiLocal("archivo_falta", "No encuentro todas las imágenes de este carrusel. Puede que se hayan movido o borrado: vuelve a cerrarlo.", 404, {
      mensaje_en: "I can't find all the images for this carousel. They may have been moved or deleted: close it again.",
    });
  }
  return { id: c.id, descripcion: c.descripcion, rutas };
}

/** Avisos de la vista previa (regla 36: también en inglés) si alguna imagen pasa de 8 MB. No bloquea. */
export function avisosLimitesCarrusel(rutas: string[]): { avisos: string[]; avisos_en: string[] } {
  const avisos: string[] = [];
  const avisos_en: string[] = [];
  rutas.forEach((r, i) => {
    const bytes = fs.statSync(r).size;
    if (bytes <= LIMITE_IMAGEN_BYTES) return;
    const mb = Math.round(bytes / 1024 / 1024);
    avisos.push(`La imagen ${i + 1} pesa ${mb} MB y Zernio admite como máximo 8 MB por imagen: es probable que la rechace.`);
    avisos_en.push(`Image ${i + 1} is ${mb} MB and Zernio accepts at most 8 MB per image: it will probably reject it.`);
  });
  return { avisos, avisos_en };
}
