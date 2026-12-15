// Versiones v2 · F2 (diseño 2026-12-13 §2): la migración 0012 crea `edicion` y `chat_mensaje` y rellena `edicion` con las
// ediciones que ya había (trabajos reelkit hechos o fallidos), numeradas 1, 2, 3… por clip original y por fecha.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { abrirBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { crearCuenta } from "@/lib/sesion";
import { CARPETA_MIGRACIONES } from "../ayuda";

const DATOS = "/Users/ana/Library/Application Support/Maestria Clips/datos";

function baseAntesDe0012(): { db: Database.Database; m: string; p: string } {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-0012-"));
  for (const f of fs.readdirSync(CARPETA_MIGRACIONES).filter((f) => /^\d{4}_.+\.sql$/.test(f) && f < "0012")) {
    fs.copyFileSync(path.join(CARPETA_MIGRACIONES, f), path.join(carpeta, f));
  }
  const db = abrirBase(":memory:");
  aplicarMigraciones(db, carpeta);
  const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
  const m = c.marca.id, p = c.persona.id;
  const T = "2026-12-01T00:00:00Z";
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES ('B1', ?, ?, 'archivo', ?, ?)").run(m, p, T, T);
  for (const k of ["K1", "K2", "K3", "K4"]) {
    db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, ruta, creado_en, actualizado_en) VALUES (?, ?, ?, 'B1', 10, 40, ?, ?, ?)").run(k, m, p, `clips/${k}.mp4`, T, T);
  }
  db.prepare("INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, creado_en, actualizado_en) VALUES ('E1', ?, ?, 'Maestría', 'estilos/E1', 'reelkit', 'validado', ?, ?)").run(m, p, T, T);
  return { db, m, p };
}

function trabajo(db: Database.Database, ids: { m: string; p: string }, t: { id: string; estado: string; creado_en: string; dominio: Record<string, string>; spec?: string; clip_salida?: string; tipo?: string }) {
  const entrada = { entradas: { video: `${DATOS}/clips/K1.mp4`, ...(t.spec ? { spec: t.spec, transcripcion: t.spec.replace("spec.json", "transcripcion.json") } : {}) }, opciones: {}, dominio: t.dominio };
  const resultado = t.estado === "hecho" ? { datos: { clip_id: t.clip_salida }, archivos: [] } : t.estado === "fallido" ? { error: "falló el render" } : null;
  db.prepare("INSERT INTO trabajo (id, marca_id, persona_id, tipo, pesado, estado, entrada_json, resultado_json, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?)").run(
    t.id, ids.m, ids.p, t.tipo ?? "reelkit", t.estado, JSON.stringify(entrada), resultado ? JSON.stringify(resultado) : null, t.creado_en, t.creado_en,
  );
}

const filas = (db: Database.Database) =>
  db.prepare("SELECT id, marca_id, persona_id, clip_origen_id, padre_id, numero, estilo_id, carpeta, cambios_json, pedido, origen, trabajo_id, clip_id, estado, calidad_json, eliminado_en FROM edicion ORDER BY clip_origen_id, numero").all() as Record<string, unknown>[];

describe("migración 0012 (edición con nombre y chat)", () => {
  it("crea edicion y chat_mensaje con sus índices", () => {
    const { db } = baseAntesDe0012();
    const nuevas = aplicarMigraciones(db, CARPETA_MIGRACIONES);
    expect(nuevas.some((n) => n.startsWith("0012_"))).toBe(true);
    const tablas = (db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((t) => t.name);
    expect(tablas).toEqual(expect.arrayContaining(["edicion", "chat_mensaje"]));
    const indices = (db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND sql IS NOT NULL").all() as { name: string }[]).map((t) => t.name);
    expect(indices).toEqual(expect.arrayContaining(["edicion_numero", "edicion_clip", "chat_mensaje_clip", "chat_mensaje_dia"]));
  });

  it("rellena una edición por cada reelkit viejo (hecho o fallido), numeradas 1 y 2 por fecha", () => {
    const { db, m, p } = baseAntesDe0012();
    // El fallido es más nuevo que el hecho, pero se inserta antes: manda creado_en, no el orden de las filas.
    trabajo(db, { m, p }, { id: "T2", estado: "fallido", creado_en: "2026-12-05T10:00:00Z", dominio: { clip_id: "K1", estilo_id: "E1" }, spec: `${DATOS}/ediciones/ED2/spec.json` });
    trabajo(db, { m, p }, { id: "T1", estado: "hecho", creado_en: "2026-12-04T10:00:00Z", dominio: { clip_id: "K1", estilo_id: "E1" }, spec: `${DATOS}/ediciones/ED1/spec.json`, clip_salida: "K2" });

    aplicarMigraciones(db, CARPETA_MIGRACIONES);
    expect(filas(db)).toEqual([
      { id: "ED1", marca_id: m, persona_id: p, clip_origen_id: "K1", padre_id: null, numero: 1, estilo_id: "E1", carpeta: "ediciones/ED1", cambios_json: null, pedido: null, origen: "estilo", trabajo_id: "T1", clip_id: "K2", estado: "hecha", calidad_json: null, eliminado_en: null },
      { id: "ED2", marca_id: m, persona_id: p, clip_origen_id: "K1", padre_id: null, numero: 2, estilo_id: "E1", carpeta: "ediciones/ED2", cambios_json: null, pedido: null, origen: "estilo", trabajo_id: "T2", clip_id: null, estado: "fallida", calidad_json: null, eliminado_en: null },
    ]);
    const fechas = db.prepare("SELECT creado_en, actualizado_en FROM edicion WHERE id = 'ED1'").get();
    expect(fechas).toEqual({ creado_en: "2026-12-04T10:00:00Z", actualizado_en: "2026-12-04T10:00:00Z" });
    expect(db.pragma("foreign_key_check")).toEqual([]);
  });

  it("no rellena validaciones de estilo, trabajos sin terminar ni otros motores; una edición de un clip editado cuenta en su clip original", () => {
    const { db, m, p } = baseAntesDe0012();
    trabajo(db, { m, p }, { id: "T1", estado: "hecho", creado_en: "2026-12-04T10:00:00Z", dominio: { clip_id: "K1", estilo_id: "E1" }, spec: `${DATOS}/ediciones/ED1/spec.json`, clip_salida: "K2" });
    // Se edita el clip ya editado (K2) con otro estilo → sale K3; su original sigue siendo K1.
    trabajo(db, { m, p }, { id: "T3", estado: "hecho", creado_en: "2026-12-06T10:00:00Z", dominio: { clip_id: "K2", estilo_id: "E1" }, spec: "ediciones/ED3/spec.json", clip_salida: "K3" });
    trabajo(db, { m, p }, { id: "T4", estado: "hecho", creado_en: "2026-12-07T10:00:00Z", dominio: { clip_id: "K4" }, spec: `${DATOS}/ediciones/ED4/spec.json`, clip_salida: "NOEXISTE" });
    trabajo(db, { m, p }, { id: "TV", estado: "hecho", creado_en: "2026-12-03T10:00:00Z", dominio: { validar_estilo_id: "E1" }, spec: `${DATOS}/estilos/E1/spec.json` });
    trabajo(db, { m, p }, { id: "TC", estado: "en_cola", creado_en: "2026-12-08T10:00:00Z", dominio: { clip_id: "K1", estilo_id: "E1" }, spec: `${DATOS}/ediciones/EDC/spec.json` });
    trabajo(db, { m, p }, { id: "TX", estado: "hecho", creado_en: "2026-12-08T10:00:00Z", dominio: { clip_id: "K1" }, tipo: "versiones", clip_salida: "K1" });

    aplicarMigraciones(db, CARPETA_MIGRACIONES);
    expect(filas(db).map((f) => [f.id, f.clip_origen_id, f.numero, f.trabajo_id, f.clip_id, f.estilo_id, f.carpeta])).toEqual([
      ["ED1", "K1", 1, "T1", "K2", "E1", "ediciones/ED1"],
      ["ED3", "K1", 2, "T3", "K3", "E1", "ediciones/ED3"],
      // Sin estilo en el dominio → NULL; un clip de salida que no existe no rompe la clave foránea → NULL.
      ["ED4", "K4", 1, "T4", null, null, "ediciones/ED4"],
    ]);
    expect(db.pragma("foreign_key_check")).toEqual([]);
  });

  it("un id de carpeta repetido o vacío usa el id del trabajo; vale la ÚLTIMA «/ediciones/» de la ruta", () => {
    const { db, m, p } = baseAntesDe0012();
    const RARO = "/Users/ana/ediciones/Mis ediciones/datos";
    trabajo(db, { m, p }, { id: "T1", estado: "hecho", creado_en: "2026-12-04T10:00:00Z", dominio: { clip_id: "K1" }, spec: `${RARO}/ediciones/EDX/spec.json`, clip_salida: "K2" });
    trabajo(db, { m, p }, { id: "T2", estado: "fallido", creado_en: "2026-12-05T10:00:00Z", dominio: { clip_id: "K1" }, spec: `${DATOS}/ediciones/EDX/spec.json` });
    trabajo(db, { m, p }, { id: "T3", estado: "fallido", creado_en: "2026-12-06T10:00:00Z", dominio: { clip_id: "K1" }, spec: `${DATOS}/ediciones//spec.json` });
    trabajo(db, { m, p }, { id: "T4", estado: "fallido", creado_en: "2026-12-07T10:00:00Z", dominio: { clip_id: "K1" }, spec: `${RARO}/ediciones/ED4/spec.json` });
    trabajo(db, { m, p }, { id: "T5", estado: "fallido", creado_en: "2026-12-08T10:00:00Z", dominio: { clip_id: "K1" }, spec: `/Users/ana/Mis ediciones/otra/spec.json` });
    expect(() => aplicarMigraciones(db, CARPETA_MIGRACIONES)).not.toThrow();
    expect(filas(db).map((f) => [f.id, f.numero, f.carpeta])).toEqual([
      ["T1", 1, "trabajos/T1/entrada"],
      ["T2", 2, "trabajos/T2/entrada"],
      ["T3", 3, "trabajos/T3/entrada"],
      ["ED4", 4, "ediciones/ED4"],
      ["T5", 5, "trabajos/T5/entrada"],
    ]);
  });

  it("una base con la 0012 ya anotada (versión vieja del archivo) arranca igual: se anota por nombre y no se repite", () => {
    const { db } = baseAntesDe0012();
    aplicarMigraciones(db, CARPETA_MIGRACIONES);
    expect(aplicarMigraciones(db, CARPETA_MIGRACIONES)).toEqual([]);
    expect((db.prepare("SELECT COUNT(*) AS n FROM migracion WHERE nombre = '0012_edicion_chat.sql'").get() as { n: number }).n).toBe(1);
  });

  it("edicion y chat_mensaje rechazan estados, orígenes y roles que no existen, y un número repetido en el mismo clip", () => {
    const { db, m, p } = baseAntesDe0012();
    aplicarMigraciones(db, CARPETA_MIGRACIONES);
    const T = "2026-12-01T00:00:00Z";
    const ins = db.prepare("INSERT INTO edicion (id, marca_id, persona_id, clip_origen_id, numero, carpeta, origen, estado, creado_en, actualizado_en) VALUES (?, ?, ?, 'K1', ?, 'ediciones/x', ?, ?, ?, ?)");
    ins.run("A", m, p, 1, "estilo", "en_cola", T, T);
    expect(() => ins.run("B", m, p, 1, "chat", "en_cola", T, T)).toThrow(/UNIQUE/);
    expect(() => ins.run("C", m, p, 2, "inventado", "en_cola", T, T)).toThrow(/CHECK/);
    expect(() => ins.run("D", m, p, 3, "chat", "lista", T, T)).toThrow(/CHECK/);
    const chat = db.prepare("INSERT INTO chat_mensaje (id, marca_id, persona_id, clip_origen_id, edicion_base_id, rol, texto, resultado, creado_en, actualizado_en) VALUES (?, ?, ?, 'K1', 'A', ?, 'hola', ?, ?, ?)");
    chat.run("M1", m, p, "persona", null, T, T);
    chat.run("M2", m, p, "claude", "cambio", T, T);
    expect(() => chat.run("M3", m, p, "sistema", null, T, T)).toThrow(/CHECK/);
    expect(() => chat.run("M4", m, p, "claude", "quiza", T, T)).toThrow(/CHECK/);
  });
});
