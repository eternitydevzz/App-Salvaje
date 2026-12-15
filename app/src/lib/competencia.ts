// Competencia: cuentas de Instagram a vigilar y sus reels (ScrapeCreators). Cada búsqueda gasta 1 crédito:
// se anota ANTES de pedirla (credito_gasto), con aviso al 80 % del tope mensual y confirmación extra al superarlo.
import type Database from "better-sqlite3";
import { ErrorApiLocal } from "./api";
import { leerSecreto, simulando } from "./conexiones";
import { conIntegracion } from "./integraciones";
import { nuevoId } from "./ulid";
import { ahoraIso, mesLocal } from "./fechas";
import { crearClienteScrapeCreators } from "@/integraciones/scrapecreators/cliente";
import type { Fetch } from "@/integraciones/comun/http";

export interface CuentaCompetencia {
  id: string;
  red: "instagram";
  usuario: string;
  media_vistas: number | null;
  creado_en: string;
}

export interface VideoCompetencia {
  id: string;
  cuenta_competencia_id: string;
  url: string;
  vistas: number | null;
  veces_sobre_media: number | null;
  duracion_s: number | null;
  transcripcion: string | null;
  /** Etiquetas de gancho (diseño 2026-12-14-etiquetas-gancho): tipo puesto por Claude; null = sin etiquetar. */
  gancho_tipo: string | null;
  creado_en: string;
}

const CUENTA = "id, red, usuario, media_vistas, creado_en";
export const CREDITOS_POR_BUSQUEDA = 1; // documentación de ScrapeCreators: 1 crédito por petición de reels

export function listarCompetencia(db: Database.Database, marca_id: string): CuentaCompetencia[] {
  return db.prepare(`SELECT ${CUENTA} FROM cuenta_competencia WHERE marca_id = ? AND eliminado_en IS NULL ORDER BY id`).all(marca_id) as CuentaCompetencia[];
}

export function leerCompetencia(db: Database.Database, marca_id: string, id: string): CuentaCompetencia | null {
  return (db.prepare(`SELECT ${CUENTA} FROM cuenta_competencia WHERE id = ? AND marca_id = ? AND eliminado_en IS NULL`).get(id, marca_id) as CuentaCompetencia | undefined) ?? null;
}

export function crearCompetencia(db: Database.Database, ids: { marca_id: string; persona_id: string }, datos: Record<string, unknown>): CuentaCompetencia {
  if (datos.red !== "instagram") throw new ErrorApiLocal("datos_invalidos", "En esta versión solo se puede vigilar Instagram.", 400, { mensaje_en: "In this version only Instagram can be watched.", campo: "red" });
  const usuario = typeof datos.usuario === "string" ? datos.usuario.trim().replace(/^@/, "").toLowerCase() : "";
  if (!/^[a-z0-9._]{1,30}$/.test(usuario)) throw new ErrorApiLocal("datos_invalidos", "Escribe el usuario de Instagram (letras, números, punto o guion bajo).", 400, {
    mensaje_en: "Type the Instagram username (letters, numbers, dot or underscore).",
    campo: "usuario",
  });
  if (db.prepare("SELECT 1 FROM cuenta_competencia WHERE marca_id = ? AND red = 'instagram' AND usuario = ? AND eliminado_en IS NULL").get(ids.marca_id, usuario)) {
    throw new ErrorApiLocal("ya_existe", `@${usuario} ya está en tu competencia.`, 409);
  }
  const id = nuevoId();
  const ahora = ahoraIso();
  db.prepare("INSERT INTO cuenta_competencia (id, marca_id, persona_id, red, usuario, creado_en, actualizado_en) VALUES (?, ?, ?, 'instagram', ?, ?, ?)").run(id, ids.marca_id, ids.persona_id, usuario, ahora, ahora);
  return db.prepare(`SELECT ${CUENTA} FROM cuenta_competencia WHERE id = ?`).get(id) as CuentaCompetencia;
}

/** Qué pasará al buscar los reels de una cuenta, en español y en inglés (regla 32: `que_pasara` y `que_pasara_en`). */
export function quePasaraBusqueda(usuario: string): { que_pasara: string; que_pasara_en: string } {
  return {
    que_pasara: `Se traerán los últimos reels de @${usuario} con ScrapeCreators y se marcarán los que superan su media de vistas.`,
    que_pasara_en: `The latest reels from @${usuario} will be fetched with ScrapeCreators, and the ones above their average views will be marked.`,
  };
}

/** Mes de créditos en la hora de Mazatlán (informe 17, punto 3). */
export function mesDe(fecha: Date): string {
  return mesLocal(fecha);
}

export function creditosDelMes(db: Database.Database, marca_id: string, ahora: Date = new Date()): number {
  const f = db.prepare("SELECT COALESCE(SUM(creditos), 0) n FROM credito_gasto WHERE marca_id = ? AND servicio = 'scrapecreators' AND mes = ? AND eliminado_en IS NULL").get(marca_id, mesDe(ahora)) as { n: number };
  return f.n;
}

export interface EstadoTope {
  usados: number;
  tope: number | null;
  avisos: string[];
  /** Regla 41: los mismos avisos, en el mismo orden y con los mismos datos, en inglés. */
  avisos_en: string[];
  /** Con esta búsqueda se alcanza o se pasa el tope (FR-012: «al alcanzarlo»): pide una confirmación extra. */
  supera: boolean;
}

export function estadoTope(db: Database.Database, marca_id: string, coste: number, ahora: Date = new Date()): EstadoTope {
  const usados = creditosDelMes(db, marca_id, ahora);
  const tope = (db.prepare("SELECT tope_creditos_mes t FROM marca WHERE id = ?").get(marca_id) as { t: number | null } | undefined)?.t ?? null;
  const avisos: string[] = [];
  const avisos_en: string[] = [];
  let supera = false;
  if (tope !== null) {
    if (usados + coste >= tope) {
      supera = true;
      avisos.push(`Con esta búsqueda alcanzarías o superarías tu tope de este mes (${usados} de ${tope} créditos usados). Hace falta una confirmación extra.`);
      avisos_en.push(`This search would reach or go over your limit for this month (${usados} of ${tope} credits used). An extra confirmation is needed.`);
    } else if (usados + coste >= tope * 0.8) {
      avisos.push(`Llevas ${usados} de ${tope} créditos este mes: con esta búsqueda pasas del 80 % de tu tope.`);
      avisos_en.push(`You have used ${usados} of ${tope} credits this month: this search takes you past 80 % of your limit.`);
    }
  }
  return { usados, tope, avisos, avisos_en, supera };
}

export interface ResultadoBusqueda {
  cuenta: CuentaCompetencia;
  videos: VideoCompetencia[];
  superan_media: number;
  creditos: number;
}

export async function buscarReels(
  db: Database.Database,
  ids: { marca_id: string; persona_id: string },
  cuenta: CuentaCompetencia,
  opciones: { fetch?: Fetch; simular?: boolean; ahora?: Date } = {},
): Promise<ResultadoBusqueda> {
  const simular = opciones.simular ?? simulando();
  const ahora = opciones.ahora ?? new Date();
  if (!simular && !leerSecreto(db, ids.marca_id, "scrapecreators")) {
    throw new ErrorApiLocal("sin_clave", "Falta la clave de ScrapeCreators. Añádela en Ajustes → Conexiones.");
  }
  const cliente = crearClienteScrapeCreators({
    clave: () => leerSecreto(db, ids.marca_id, "scrapecreators"),
    simular,
    fetch: opciones.fetch,
    // Se apunta ANTES de pedir: si la petición falla a medias, el gasto queda anotado (lo prudente).
    antesDeGastar: (g) => {
      const t = ahoraIso();
      db.prepare("INSERT INTO credito_gasto (id, marca_id, persona_id, servicio, creditos, mes, referencia, creado_en, actualizado_en) VALUES (?, ?, ?, 'scrapecreators', ?, ?, ?, ?, ?)").run(
        nuevoId(), ids.marca_id, ids.persona_id, g.creditos, mesDe(ahora), g.referencia, t, t,
      );
    },
  });
  const r = await conIntegracion(db, ids, "competencia.buscar", () => cliente.reelsDeUsuario({ usuario: cuenta.usuario }));

  const conVistas = r.reels.filter((x): x is typeof x & { vistas: number; url: string } => x.vistas !== null && x.url !== null);
  const media = conVistas.length ? conVistas.reduce((t, x) => t + x.vistas, 0) / conVistas.length : null;
  const t = ahoraIso();
  db.transaction(() => {
    db.prepare("UPDATE cuenta_competencia SET media_vistas = ?, actualizado_en = ? WHERE id = ?").run(media, t, cuenta.id);
    for (const x of r.reels) {
      if (!x.url) continue;
      const veces = media && x.vistas !== null ? Math.round((x.vistas / media) * 100) / 100 : null;
      const existente = db.prepare("SELECT id FROM video_competencia WHERE cuenta_competencia_id = ? AND url = ? AND eliminado_en IS NULL").get(cuenta.id, x.url) as { id: string } | undefined;
      if (existente) {
        db.prepare("UPDATE video_competencia SET vistas = ?, veces_sobre_media = ?, duracion_s = COALESCE(?, duracion_s), actualizado_en = ? WHERE id = ?").run(x.vistas, veces, x.duracion_s, t, existente.id);
      } else {
        db.prepare("INSERT INTO video_competencia (id, marca_id, persona_id, cuenta_competencia_id, url, vistas, veces_sobre_media, duracion_s, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
          nuevoId(), ids.marca_id, ids.persona_id, cuenta.id, x.url, x.vistas, veces, x.duracion_s, t, t,
        );
      }
    }
  })();
  const videos = listarVideosCompetencia(db, ids.marca_id, cuenta.id);
  return { cuenta: leerCompetencia(db, ids.marca_id, cuenta.id)!, videos, superan_media: videos.filter((v) => (v.veces_sobre_media ?? 0) > 1).length, creditos: CREDITOS_POR_BUSQUEDA };
}

export function listarVideosCompetencia(db: Database.Database, marca_id: string, cuenta_id?: string): VideoCompetencia[] {
  const sql = `SELECT id, cuenta_competencia_id, url, vistas, veces_sobre_media, duracion_s, transcripcion, gancho_tipo, creado_en FROM video_competencia
                WHERE marca_id = ? AND eliminado_en IS NULL ${cuenta_id ? "AND cuenta_competencia_id = ?" : ""}
                ORDER BY veces_sobre_media IS NULL, veces_sobre_media DESC, id`;
  return (cuenta_id ? db.prepare(sql).all(marca_id, cuenta_id) : db.prepare(sql).all(marca_id)) as VideoCompetencia[];
}
