// GET /api/galeria?estado=&orden=&q= (Versiones v2, diseño 2026-12-13 §1 y §9): los clips originales de la marca agrupados
// por bruto, con su estado calculado, estilo, primera frase, gancho, número de ediciones y las URL de póster y vídeo.
// Solo lectura (lib/galeria.ts).
import { ok, conSesion, ErrorApiLocal } from "@/lib/api";
import { listarGaleria, ESTADOS_GALERIA, ORDENES_GALERIA, type EstadoGaleria, type OrdenGaleria } from "@/lib/galeria";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LARGO_BUSQUEDA = 200;

// Tipo de actividad de una ruta vecina: un GET no se anota en Logs (regla 3) y el texto de un tipo nuevo va en i18n/textos.ts.
export const GET = conSesion("clip.listar", async (req, ctx) => {
  const p = new URL(req.url).searchParams;
  const estado = (p.get("estado") ?? "").trim();
  const orden = (p.get("orden") ?? "").trim();
  const q = (p.get("q") ?? "").slice(0, LARGO_BUSQUEDA);
  if (estado && estado !== "todos" && !(ESTADOS_GALERIA as readonly string[]).includes(estado)) {
    throw new ErrorApiLocal("datos_invalidos", `«estado» debe ser todos, ${ESTADOS_GALERIA.join(", ")}.`, 400, { mensaje_en: `"estado" must be todos, ${ESTADOS_GALERIA.join(", ")}.`, campo: "estado" });
  }
  if (orden && !(ORDENES_GALERIA as readonly string[]).includes(orden)) {
    throw new ErrorApiLocal("datos_invalidos", `«orden» debe ser ${ORDENES_GALERIA.join(", ")}.`, 400, { mensaje_en: `"orden" must be ${ORDENES_GALERIA.join(", ")}.`, campo: "orden" });
  }
  return ok({
    brutos: listarGaleria(ctx.db, ctx.marca_id, {
      estado: estado && estado !== "todos" ? (estado as EstadoGaleria) : undefined,
      orden: orden ? (orden as OrdenGaleria) : undefined,
      q: q.trim() || undefined,
    }),
  });
});
