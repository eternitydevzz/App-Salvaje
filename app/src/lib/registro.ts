// Logs: actividad (quién, qué, dónde) y errores con contador de repeticiones (FR-037, FR-038).
import type Database from "better-sqlite3";
import type { Actividad, ErrorRegistrado, Quien } from "@/contratos/tipos";
import { nuevoId } from "./ulid";
import { ahoraIso } from "./fechas";
import { encolarCentral, rolEn } from "./central/bandeja";

export const QUIENES: Quien[] = ["persona", "claude_mcp", "claude_cli", "sistema"];

const PATRONES_SECRETO: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}/g, // claves estilo Anthropic/OpenAI
  /\b(Bearer|Token)\s+[A-Za-z0-9._~+/=-]{16,}/gi, // cabeceras de autorización
  // clave=valor; también con prefijo (access_token, client_secret, x_api_key): «\b» no corta tras «_», por eso el lookbehind.
  /(?<![A-Za-z0-9])(api[_-]?key|secret|token|password|contrasena|secreto)(["'\s:=]+)[^\s"',}]{8,}/gi,
  /\b[A-Za-z0-9_-]{40,}\b/g, // cadenas largas sin espacios
];

/** Tapa lo que tenga pinta de clave antes de guardarlo en Logs o Errores. */
export function limpiarSecretos(texto: string): string {
  let limpio = texto;
  for (const patron of PATRONES_SECRETO) {
    limpio = limpio.replace(patron, (coincidencia, p1?: string, p2?: string) => {
      if (p1 && p2 !== undefined && /^(api|secret|token|password|contrasena|secreto)/i.test(p1)) return `${p1}${p2}[oculto]`;
      if (p1 && /^(bearer|token)$/i.test(p1)) return `${p1} [oculto]`;
      return "[oculto]";
    });
  }
  return limpio;
}

interface Ids {
  marca_id: string;
  persona_id: string;
}

export function registrarActividad(
  db: Database.Database,
  datos: Ids & { quien: Quien; tipo: string; donde?: string | null; resultado?: string | null; nota?: string | null },
): void {
  const ahora = ahoraIso();
  const id = nuevoId();
  const resultado = datos.resultado == null ? null : limpiarSecretos(datos.resultado);
  const nota = datos.nota == null ? null : limpiarSecretos(datos.nota);
  db.prepare(
    `INSERT INTO actividad (id, marca_id, persona_id, quien, tipo, donde, resultado, nota, creado_en, actualizado_en)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, datos.marca_id, datos.persona_id, datos.quien, datos.tipo, datos.donde ?? null, resultado, nota, ahora, ahora);
  // v2 (B4): en modo central, también a la actividad del central (con el mismo id). En modo local no hace nada.
  encolarCentral(db, "actividad", {
    id,
    cliente_id: datos.marca_id,
    persona_id: datos.persona_id,
    rol: rolEn(db, datos.persona_id, datos.marca_id),
    quien: datos.quien,
    tipo: datos.tipo,
    donde: datos.donde ?? "",
    resultado: resultado ?? "",
    detalle: nota === null ? null : { nota },
  });
}

function aActividad(f: Record<string, unknown>): Actividad {
  return {
    id: f.id as string,
    marca_id: f.marca_id as string,
    quien: f.quien as Quien,
    tipo: f.tipo as string,
    donde: (f.donde as string) ?? null,
    resultado: (f.resultado as string) ?? null,
    nota: (f.nota as string) ?? null,
    creado_en: f.creado_en as string,
    actualizado_en: f.actualizado_en as string,
    eliminado_en: (f.eliminado_en as string) ?? null,
  };
}

export function listarActividad(
  db: Database.Database,
  marca_id: string,
  opciones: { limite?: number; quien?: Quien },
): Actividad[] {
  const limite = Math.min(Math.max(opciones.limite ?? 200, 1), 1000);
  const filtros = ["marca_id = ?", "eliminado_en IS NULL"];
  const valores: unknown[] = [marca_id];
  if (opciones.quien) {
    filtros.push("quien = ?");
    valores.push(opciones.quien);
  }
  // El id es un ULID: ordenar por él respeta el orden de llegada dentro del mismo segundo.
  const filas = db
    .prepare(`SELECT * FROM actividad WHERE ${filtros.join(" AND ")} ORDER BY id DESC LIMIT ?`)
    .all(...valores, limite) as Record<string, unknown>[];
  return filas.map(aActividad);
}

function aError(f: Record<string, unknown>): ErrorRegistrado {
  return {
    id: f.id as string,
    marca_id: f.marca_id as string,
    sitio: f.sitio as string,
    texto: f.texto as string,
    codigo: (f.codigo as string) ?? null,
    veces: f.veces as number,
    primero_en: f.primero_en as string,
    ultimo_en: f.ultimo_en as string,
    arreglado_en: (f.arreglado_en as string) ?? null,
    arreglado_por: (f.arreglado_por as Quien) ?? null,
    creado_en: f.creado_en as string,
    actualizado_en: f.actualizado_en as string,
    eliminado_en: (f.eliminado_en as string) ?? null,
  };
}

/** Registra un error. Si ya existe (misma marca, sitio y texto) suma una vez y, si estaba arreglado, lo reabre. */
/** `codigo` (migración 0009): el del error, si lo tiene, para enseñarlo en el idioma de la interfaz (regla 45). */
export function registrarError(db: Database.Database, datos: Ids & { sitio: string; texto: string; codigo?: string }): ErrorRegistrado {
  const ahora = ahoraIso();
  const texto = limpiarSecretos(datos.texto).slice(0, 2000);
  const existente = db
    .prepare("SELECT id FROM error_app WHERE marca_id = ? AND sitio = ? AND texto = ? AND eliminado_en IS NULL")
    .get(datos.marca_id, datos.sitio, texto) as { id: string } | undefined;
  if (existente) {
    db.prepare(
      `UPDATE error_app SET veces = veces + 1, ultimo_en = ?, actualizado_en = ?, arreglado_en = NULL, arreglado_por = NULL, codigo = COALESCE(?, codigo) WHERE id = ?`,
    ).run(ahora, ahora, datos.codigo ?? null, existente.id);
    const e = aError(db.prepare("SELECT * FROM error_app WHERE id = ?").get(existente.id) as Record<string, unknown>);
    encolarError(db, e, datos.persona_id);
    return e;
  }
  const id = nuevoId();
  db.prepare(
    `INSERT INTO error_app (id, marca_id, persona_id, sitio, texto, codigo, veces, primero_en, ultimo_en, creado_en, actualizado_en)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
  ).run(id, datos.marca_id, datos.persona_id, datos.sitio, texto, datos.codigo ?? null, ahora, ahora, ahora, ahora);
  const e = aError(db.prepare("SELECT * FROM error_app WHERE id = ?").get(id) as Record<string, unknown>);
  encolarError(db, e, datos.persona_id);
  return e;
}

/** v2 (B4): el error también al central (mismo id: si se repite, el upsert lo actualiza). En modo local no hace nada. */
function encolarError(db: Database.Database, e: ErrorRegistrado, persona_id: string): void {
  encolarCentral(db, "error_app", { id: e.id, cliente_id: e.marca_id, persona_id, sitio: e.sitio, texto: e.texto, codigo: e.codigo, arreglado_en: e.arreglado_en });
}

export function listarErrores(
  db: Database.Database,
  marca_id: string,
  opciones: { soloPendientes?: boolean },
): ErrorRegistrado[] {
  const pendientes = opciones.soloPendientes ? "AND arreglado_en IS NULL" : "";
  const filas = db
    .prepare(
      `SELECT * FROM error_app WHERE marca_id = ? AND eliminado_en IS NULL ${pendientes} ORDER BY ultimo_en DESC, id DESC LIMIT 500`,
    )
    .all(marca_id) as Record<string, unknown>[];
  return filas.map(aError);
}

export function marcarArreglado(db: Database.Database, marca_id: string, id: string, quien: Quien): ErrorRegistrado | null {
  const ahora = ahoraIso();
  const r = db
    .prepare(
      "UPDATE error_app SET arreglado_en = ?, arreglado_por = ?, actualizado_en = ? WHERE id = ? AND marca_id = ? AND eliminado_en IS NULL",
    )
    .run(ahora, quien, ahora, id, marca_id);
  if (r.changes === 0) return null;
  return aError(db.prepare("SELECT * FROM error_app WHERE id = ?").get(id) as Record<string, unknown>);
}
