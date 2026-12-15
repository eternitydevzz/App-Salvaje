// Bandeja hacia el central (B4). Lo local se escribe siempre primero; lo que va al central se encola aquí y se envía con
// upsert por id (mismo ULID que en local): reintentar o enviar dos veces nunca duplica (Review Focus 2 y 4).
import type Database from "better-sqlite3";
import { nuevoId } from "../ulid";
import { ahoraIso } from "../fechas";
import { hayCentral } from "./config";
import { crearClienteCentral } from "./cliente";
import type { TablaBandeja } from "./tipos";

/** Encola una fila para el central. En modo local no hace nada (la v1 no cambia). */
export function encolarCentral(db: Database.Database, tabla: TablaBandeja, fila: Record<string, unknown>): void {
  if (!hayCentral()) return;
  const ahora = ahoraIso();
  db.prepare("INSERT INTO bandeja_central (id, tabla, fila, intentos, creado_en, actualizado_en) VALUES (?, ?, ?, 0, ?, ?)").run(nuevoId(), tabla, JSON.stringify(fila), ahora, ahora);
}

/** Rol de la persona en ese cliente según su sesión central abierta (para `actividad.rol`); null si no lo sabemos. */
export function rolEn(db: Database.Database, persona_id: string, cliente_id: string): string | null {
  if (!hayCentral()) return null;
  const f = db.prepare("SELECT rol_activo FROM sesion_central WHERE persona_id = ? AND cliente_activo = ? ORDER BY actualizado_en DESC LIMIT 1").get(persona_id, cliente_id) as
    | { rol_activo: string | null }
    | undefined;
  return f?.rol_activo ?? null;
}

/** Tipo del contrato: los Reels normales son «feed»; un carrusel, «carrusel». */
function tipoCentral(tipo: string, carrusel_id: string | null): "trial" | "feed" | "carrusel" {
  if (carrusel_id) return "carrusel";
  return tipo === "trial" ? "trial" : "feed";
}

/** La publicación tal como va al central (contrato): misma id, cliente = marca, versión (o carrusel) por su ULID. */
export function filaPublicacion(db: Database.Database, id: string): Record<string, unknown> | null {
  const p = db
    .prepare(
      `SELECT p.id, p.marca_id, p.persona_id, p.version_id, p.carrusel_id, p.cuenta_social_id, p.tipo, p.estado, p.zernio_post_id, p.publicada_en, p.eliminado_en,
              v.huella_dhash, v.clip_id
         FROM publicacion p LEFT JOIN version v ON v.id = p.version_id WHERE p.id = ?`,
    )
    .get(id) as Record<string, string | null> | undefined;
  if (!p) return null;
  return {
    id: p.id,
    cliente_id: p.marca_id,
    cuenta_social_id: p.cuenta_social_id,
    persona_id: p.persona_id,
    version_id: p.version_id ?? p.carrusel_id,
    huella_dhash: p.huella_dhash ?? "",
    tipo: tipoCentral(p.tipo!, p.carrusel_id),
    estado: p.estado,
    zernio_post_id: p.zernio_post_id,
    publicada_en: p.publicada_en,
    eliminado_en: p.eliminado_en,
  };
}

/**
 * Una publicación acaba de quedar publicada: va al central, y con ella su evento «subido» (para metas y KPIs). El evento
 * lleva el id de la publicación: una por publicación, sin duplicar aunque se encole otra vez. Los carruseles no tienen clip.
 */
export function alQuedarPublicada(db: Database.Database, id: string): void {
  if (!hayCentral()) return;
  const fila = filaPublicacion(db, id);
  if (!fila) return;
  encolarCentral(db, "publicacion", fila);
  const v = db.prepare("SELECT v.clip_id FROM publicacion p JOIN version v ON v.id = p.version_id WHERE p.id = ?").get(id) as { clip_id: string } | undefined;
  if (v) {
    encolarCentral(db, "evento_clip", { id, cliente_id: fila.cliente_id, persona_id: fila.persona_id, clip_id: v.clip_id, tipo: "subido", ocurrido_en: fila.publicada_en ?? ahoraIso() });
  }
}

/** Una pasada de versiones de un clip ha terminado: evento «editado» con el id del trabajo (uno por pasada). */
export function alTerminarVersiones(db: Database.Database, d: { trabajo_id: string; cliente_id: string; persona_id: string; clip_id: string }): void {
  encolarCentral(db, "evento_clip", { id: d.trabajo_id, cliente_id: d.cliente_id, persona_id: d.persona_id, clip_id: d.clip_id, tipo: "editado", ocurrido_en: ahoraIso() });
}

const POR_PASADA = 500;
/**
 * Contrato del central (desvío de A): actividad y errores solo se insertan (ON CONFLICT DO NOTHING: la RLS no deja
 * actualizarlos); el resto, upsert normal por id (la segunda vez actualiza la fila).
 */
const SOLO_INSERTAR = new Set(["actividad", "error_app"]);
let cadena: Promise<unknown> = Promise.resolve();

/**
 * Envía lo que haya en la bandeja (en orden de llegada, así el cliente va antes que sus cuentas y estas antes que sus
 * publicaciones). Cada fila: upsert por id; si sale bien se borra; si no, intentos + 1 y el error. Una pasada a la vez.
 */
export function vaciarBandeja(db: Database.Database, token: string): Promise<{ enviadas: number; fallidas: number }> {
  const p = cadena.then(() => vaciar(db, token));
  cadena = p.catch(() => {});
  return p;
}

async function vaciar(db: Database.Database, token: string): Promise<{ enviadas: number; fallidas: number }> {
  const filas = db.prepare("SELECT id, tabla, fila FROM bandeja_central ORDER BY id LIMIT ?").all(POR_PASADA) as { id: string; tabla: string; fila: string }[];
  if (!filas.length) return { enviadas: 0, fallidas: 0 };
  const central = crearClienteCentral(token);
  let enviadas = 0;
  let fallidas = 0;
  for (const f of filas) {
    let error: string | null = null;
    try {
      const r = await central.from(f.tabla).upsert(JSON.parse(f.fila), { onConflict: "id", ignoreDuplicates: SOLO_INSERTAR.has(f.tabla) });
      if (r.error) error = r.error.message || String(r.error.code ?? "error");
    } catch (e) {
      error = (e as Error)?.message || String(e);
    }
    if (error === null) {
      db.prepare("DELETE FROM bandeja_central WHERE id = ?").run(f.id);
      enviadas += 1;
    } else {
      db.prepare("UPDATE bandeja_central SET intentos = intentos + 1, ultimo_error = ?, actualizado_en = ? WHERE id = ?").run(error.slice(0, 500), ahoraIso(), f.id);
      fallidas += 1;
    }
  }
  return { enviadas, fallidas };
}
