// Trial Reels (v2, F4b, V2-FR-028): «Trials activos» y «Ganadores» para la pantalla /trials, y «Al feed».
// Al feed lo decide y lo marca una persona: Zernio no lo hace por API ([sin comprobar] en la spec), así que se explica
// cómo hacerlo en Instagram. Desde entonces deja «Trials activos» y cuenta como feed en el aviso 6:1 (V2-FR-027).
import type Database from "better-sqlite3";
import { ErrorApiLocal } from "./api";
import { ahoraIso } from "./fechas";
import { calcularGanadores } from "./metricas";

export interface FilaTrial {
  publicacion_id: string;
  version_id: string | null;
  titulo: string;
  usuario: string;
  red: string;
  publicada_en: string | null;
  vistas: number | null;
  retencion: number | null;
  compartidos: number | null;
  comentarios: number | null;
  pegando: boolean;
  al_feed_en: string | null;
}

export interface ListaTrials {
  activos: FilaTrial[];
  ganadores: FilaTrial[];
  umbral_pegando: number;
}

interface FilaBase {
  id: string;
  version_id: string | null;
  tipo: string;
  publicada_en: string | null;
  al_feed_en: string | null;
  usuario: string;
  red: string;
  gancho: string | null;
  descripcion: string | null;
  formato: string | null;
}

/** El nombre de la fila: el gancho; si no, la primera línea de la descripción; si no, el formato. */
function titulo(f: FilaBase): string {
  const linea = (f.descripcion ?? "").split("\n")[0].trim();
  return (f.gancho?.trim() || linea || f.formato || "—").slice(0, 120);
}

export function listarTrials(db: Database.Database, marca_id: string, ahora: Date = new Date()): ListaTrials {
  const filas = db
    .prepare(
      `SELECT p.id, p.version_id, p.tipo, p.publicada_en, p.al_feed_en, c.usuario, c.red, v.gancho, v.descripcion, v.formato
         FROM publicacion p JOIN cuenta_social c ON c.id = p.cuenta_social_id LEFT JOIN version v ON v.id = p.version_id
        WHERE p.marca_id = ? AND p.estado = 'publicada' AND p.eliminado_en IS NULL AND p.retirada_en IS NULL
        ORDER BY p.publicada_en DESC, p.id DESC`,
    )
    .all(marca_id) as FilaBase[];
  const ultimas = new Map<string, { vistas: number | null; retencion: number | null; compartidos: number | null; comentarios: number | null }>();
  const sql = `SELECT publicacion_id, vistas, retencion, compartidos, comentarios FROM (
      SELECT publicacion_id, vistas, retencion, compartidos, comentarios, ROW_NUMBER() OVER (PARTITION BY publicacion_id ORDER BY leida_en DESC, id DESC) AS n
        FROM metrica WHERE marca_id = ? AND eliminado_en IS NULL
    ) WHERE n = 1`;
  for (const m of db.prepare(sql).all(marca_id) as { publicacion_id: string; vistas: number | null; retencion: number | null; compartidos: number | null; comentarios: number | null }[]) {
    ultimas.set(m.publicacion_id, m);
  }
  const g = calcularGanadores(db, marca_id, ahora);
  const pegando = new Set(g.pegando);
  const aFila = (f: FilaBase): FilaTrial => {
    const m = ultimas.get(f.id);
    return {
      publicacion_id: f.id,
      version_id: f.version_id,
      titulo: titulo(f),
      usuario: f.usuario,
      red: f.red,
      publicada_en: f.publicada_en,
      vistas: m?.vistas ?? null,
      retencion: m?.retencion ?? null,
      compartidos: m?.compartidos ?? null,
      comentarios: m?.comentarios ?? null,
      pegando: pegando.has(f.id),
      al_feed_en: f.al_feed_en,
    };
  };
  const porId = new Map(filas.map((f) => [f.id, f]));
  const activos = filas.filter((f) => f.tipo === "trial" && !f.al_feed_en).map(aFila);
  const ganadores = g.ganadores
    .filter((x) => x.publicacion_id && porId.has(x.publicacion_id))
    .map((x) => ({ ...aFila(porId.get(x.publicacion_id!)!), vistas: x.vistas ?? ultimas.get(x.publicacion_id!)?.vistas ?? null, pegando: x.pegando }))
    .sort((a, b) => (b.vistas ?? -1) - (a.vistas ?? -1));
  return { activos, ganadores, umbral_pegando: g.umbral_pegando };
}

/** Cómo se pasa un Trial Reel al feed en Instagram (la app no puede: Zernio no lo hace por API). */
export const COMO_AL_FEED =
  "Hazlo en Instagram: abre el Trial Reel desde tu perfil (pestaña de Reels → Trial Reels), pulsa «Compartir con los seguidores» y confírmalo. La app solo lo anota.";
export const COMO_AL_FEED_EN =
  "Do it in Instagram: open the Trial Reel from your profile (Reels tab → Trial Reels), tap “Share to followers” and confirm. The app only records it.";

export function pasarAlFeed(
  db: Database.Database,
  ids: { marca_id: string; persona_id: string },
  publicacion_id: unknown,
): { publicacion_id: string; al_feed_en: string; como: string; como_en: string } {
  if (typeof publicacion_id !== "string" || !publicacion_id.trim()) {
    throw new ErrorApiLocal("datos_invalidos", "Indica el Trial Reel que pasas al feed.", 400, { mensaje_en: "Choose the Trial Reel you are moving to the feed.", campo: "publicacion_id" });
  }
  const p = db
    .prepare("SELECT id, tipo, estado, al_feed_en FROM publicacion WHERE id = ? AND marca_id = ? AND eliminado_en IS NULL")
    .get(publicacion_id.trim(), ids.marca_id) as { id: string; tipo: string; estado: string; al_feed_en: string | null } | undefined;
  if (!p) throw new ErrorApiLocal("no_encontrado", "No existe esa publicación.", 404, { mensaje_en: "That post does not exist." });
  if (p.tipo !== "trial" || p.estado !== "publicada") {
    throw new ErrorApiLocal("no_es_trial", "Solo se pasan al feed los Trial Reels publicados.", 409, { mensaje_en: "Only published Trial Reels can be moved to the feed." });
  }
  let cuando = p.al_feed_en;
  if (!cuando) {
    cuando = ahoraIso();
    db.prepare("UPDATE publicacion SET al_feed_en = ?, al_feed_por = ?, actualizado_en = ? WHERE id = ? AND al_feed_en IS NULL").run(cuando, ids.persona_id, cuando, p.id);
  }
  return { publicacion_id: p.id, al_feed_en: cuando, como: COMO_AL_FEED, como_en: COMO_AL_FEED_EN };
}
