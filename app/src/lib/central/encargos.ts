// Trabajador de encargos (B5, V2-FR-052): lo que otra persona pide desde el central («Aprobar y publicar», «crear
// versiones») lo ejecuta la app de quien debe hacerlo, con su archivo y su clave, cuando está abierta. El central nunca
// publica. `tomar_encargos()` (A4) marca en_curso y devuelve los pendientes de la persona del JWT. Uno a la vez.
import type Database from "better-sqlite3";
import { ErrorApiLocal } from "../api";
import { ahoraIso } from "../fechas";
import { registrarActividad, registrarError } from "../registro";
import { prepararPublicacion, exigirSeguidoresTrial, avisosLimites, publicar } from "../publicaciones";
import { leerClip, rutaEnDatos } from "../brutos";
import { colaDeLaApp } from "../trabajos";
import type { Cola } from "../cola";
import { crearClienteCentral } from "./cliente";
import { personaDelToken } from "./clientes";
import type { EncargoCentral } from "./tipos";

type Resultado = { estado: "hecho" | "fallido"; resultado: Record<string, unknown> };

const fallido = (motivo: string, codigo?: string): Resultado => ({ estado: "fallido", resultado: codigo ? { motivo, codigo } : { motivo } });

/** Publicar: las mismas dos fases que la app (vista previa y confirmar), con las reglas FR-031 en las dos. */
async function publicarEncargo(db: Database.Database, e: EncargoCentral): Promise<Resultado> {
  const d = e.datos ?? {};
  const version_id = typeof d.version_id === "string" ? d.version_id : "";
  const existe = db.prepare("SELECT 1 FROM version WHERE id = ? AND marca_id = ? AND eliminado_en IS NULL").get(version_id, e.cliente_id);
  if (!existe) return fallido("Esta versión no está en este equipo.", "version_no_esta");
  const pedido = { version_id, cuenta_social_id: d.cuenta_social_id, tipo: d.tipo, texto: d.texto, programada_para: d.programada_para };
  // Paso 1 (vista previa): reglas, archivo, clave, y los 200 seguidores de un Trial Reel.
  const previa = prepararPublicacion(db, e.cliente_id, pedido);
  await exigirSeguidoresTrial(db, e.cliente_id, previa);
  await avisosLimites(previa);
  // Paso 2 (confirmar): se vuelve a preparar, como POST /api/publicaciones, y se publica.
  const preparada = prepararPublicacion(db, e.cliente_id, previa.pedido as unknown as Record<string, unknown>);
  const hecha = await publicar(db, { marca_id: e.cliente_id, persona_id: e.ejecuta }, preparada);
  return { estado: "hecho", resultado: { publicacion_id: hecha.id, estado: hecha.estado, zernio_post_id: hecha.zernio_post_id, url: hecha.url, avisos: hecha.avisos } };
}

function esperarTrabajo(cola: Cola, db: Database.Database, id: string): Promise<{ estado: string; resultado: Record<string, unknown> | null }> {
  return new Promise((resolver) => {
    let quitar: () => void = () => {};
    const mirar = () => {
      const t = db.prepare("SELECT estado, resultado_json FROM trabajo WHERE id = ?").get(id) as { estado: string; resultado_json: string | null } | undefined;
      if (!t || (t.estado !== "hecho" && t.estado !== "fallido")) return;
      quitar();
      resolver({ estado: t.estado, resultado: t.resultado_json ? (JSON.parse(t.resultado_json) as Record<string, unknown>) : null });
    };
    quitar = cola.escuchar(id, mirar);
    mirar();
  });
}

/** Crear versiones: el mismo trabajo que POST /api/clips/:id/versiones; el encargo queda hecho cuando termina el motor. */
async function crearVersionesEncargo(db: Database.Database, e: EncargoCentral): Promise<Resultado> {
  const d = e.datos ?? {};
  const clip = typeof d.clip_id === "string" ? leerClip(db, e.cliente_id, d.clip_id) : null;
  if (!clip) return fallido("Este clip no está en este equipo.", "clip_no_esta");
  const video = rutaEnDatos(clip.ruta);
  if (!video) return fallido("No encuentro el vídeo de este clip.", "archivo_falta");
  const titulo = typeof d.titulo === "string" && d.titulo.trim() ? d.titulo.trim().slice(0, 120) : null;
  const cola = colaDeLaApp(db);
  const t = cola.encolar({
    marca_id: e.cliente_id,
    persona_id: e.ejecuta,
    tipo: "versiones",
    entrada: { entradas: { video }, opciones: titulo ? { titulo_texto: titulo } : {}, dominio: { clip_id: clip.id } },
  });
  const fin = await esperarTrabajo(cola, db, t.id);
  if (fin.estado === "hecho") return { estado: "hecho", resultado: { trabajo_id: t.id } };
  return { estado: "fallido", resultado: { trabajo_id: t.id, motivo: String(fin.resultado?.error ?? "El motor de versiones falló.") } };
}

async function ejecutar(db: Database.Database, e: EncargoCentral): Promise<Resultado> {
  try {
    if (e.tipo === "publicar") return await publicarEncargo(db, e);
    if (e.tipo === "crear_versiones") return await crearVersionesEncargo(db, e);
    return fallido(`Esta app no sabe hacer encargos de tipo «${String(e.tipo)}».`, "tipo_desconocido");
  } catch (err) {
    if (err instanceof ErrorApiLocal) return fallido(err.message, err.codigo);
    return fallido((err as Error)?.message || String(err), "error_interno");
  }
}

let ocupado = false;

/**
 * F1c: resultados de encargos ya hechos que el central aún no ha aceptado (sin red). Se reenvían en la siguiente pasada
 * antes de tomar encargos nuevos. Si la app se cierra, el resultado sale de su línea de Logs (nota JSON).
 */
const resultadosPendientes = new Map<string, Resultado>();

/** Solo para pruebas: como si la app se hubiera cerrado. */
export function olvidarResultadosPendientes(): void {
  resultadosPendientes.clear();
}

/** El resultado guardado en Logs al hacer el encargo (`nota` = { estado, resultado }); null si esta app no lo hizo. */
function resultadoDeLogs(db: Database.Database, id: string): Resultado | null {
  const f = db.prepare("SELECT nota FROM actividad WHERE donde = ? AND tipo LIKE 'encargo.%' ORDER BY creado_en DESC LIMIT 1").get(`encargo ${id}`) as { nota: string | null } | undefined;
  if (!f?.nota) return null;
  try {
    const r = JSON.parse(f.nota) as Partial<Resultado>;
    if ((r.estado === "hecho" || r.estado === "fallido") && r.resultado && typeof r.resultado === "object") return { estado: r.estado, resultado: r.resultado };
  } catch {
    /* nota de otra cosa */
  }
  return null;
}

async function guardarEnCentral(central: ReturnType<typeof crearClienteCentral>, id: string, r: Resultado): Promise<void> {
  const u = await central.from("encargo").update({ estado: r.estado, resultado: r.resultado, actualizado_en: ahoraIso() }).eq("id", id);
  if (u.error) throw new Error(u.error.message || String(u.error.code ?? "error"));
}

/**
 * Encargos de esta persona que el central aún ve `en_curso`: si esta app ya los hizo (en memoria o en Logs), manda su
 * resultado. Los que esta app no ha hecho no se tocan (nunca se ejecutan dos veces). false si el central no responde.
 */
async function reenviarResultados(db: Database.Database, central: ReturnType<typeof crearClienteCentral>, yo: string): Promise<boolean> {
  let enCurso: { id: string }[];
  try {
    const r = await central.from("encargo").select("id").eq("ejecuta", yo).eq("estado", "en_curso").is("eliminado_en", null);
    if (r.error) return false;
    enCurso = (r.data ?? []) as { id: string }[];
  } catch {
    return false;
  }
  for (const { id } of enCurso) {
    const r = resultadosPendientes.get(id) ?? resultadoDeLogs(db, id);
    if (!r) continue;
    try {
      await guardarEnCentral(central, id, r);
      resultadosPendientes.delete(id);
    } catch {
      resultadosPendientes.set(id, r);
      return false; // sigue sin red: se reintenta en la siguiente pasada
    }
  }
  return true;
}

/** Toma los encargos pendientes de la persona del token y los hace uno a uno. Devuelve cuántos ha atendido. */
export async function atenderEncargos(db: Database.Database, token: string): Promise<number> {
  if (ocupado) return 0;
  ocupado = true;
  try {
    const central = crearClienteCentral(token);
    if (!(await reenviarResultados(db, central, personaDelToken(token)))) return 0;
    let encargos: EncargoCentral[];
    try {
      const r = await central.rpc("tomar_encargos");
      if (r.error) return 0;
      encargos = (r.data ?? []) as EncargoCentral[];
    } catch {
      return 0; // sin red: se vuelve a mirar en la siguiente pasada
    }
    for (const e of encargos) {
      const r = await ejecutar(db, e);
      const local = db.prepare("SELECT 1 FROM marca WHERE id = ?").get(e.cliente_id) ? e.cliente_id : null;
      if (local) {
        registrarActividad(db, {
          marca_id: local,
          persona_id: e.ejecuta,
          quien: "sistema",
          tipo: `encargo.${e.tipo}`,
          donde: `encargo ${e.id}`,
          resultado: r.estado === "hecho" ? "ok" : `fallido: ${String(r.resultado.motivo)}`,
          // F1c: el resultado entero, para reenviarlo al central si ahora no lo acepta y la app se cierra.
          nota: JSON.stringify(r),
        });
      }
      try {
        await guardarEnCentral(central, e.id, r);
      } catch (err) {
        // El encargo se hizo pero el central no se enteró: queda en_curso allí y se reenvía en la siguiente pasada (F1c).
        resultadosPendientes.set(e.id, r);
        if (local) registrarError(db, { marca_id: local, persona_id: e.ejecuta, sitio: "central.encargos", texto: `No pude guardar en el central el resultado del encargo ${e.id} (${r.estado}): ${(err as Error)?.message || String(err)}. Se reintenta al volver la red.` });
      }
    }
    return encargos.length;
  } finally {
    ocupado = false;
  }
}
