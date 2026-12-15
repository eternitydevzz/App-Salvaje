// Versiones v2 · F2 (diseño 2026-12-13 §2 y §7): lib/ediciones.ts, la edición con nombre.
import { describe, it, expect, beforeEach } from "vitest";
import type Database from "better-sqlite3";
import { prepararApp } from "../ayuda";
import { crearCuenta } from "@/lib/sesion";
import { nuevoId } from "@/lib/ulid";
import {
  crearEdicion,
  obtenerEdicion,
  edicionDeTrabajo,
  marcarEdicion,
  listarEdicionesDeClip,
  clipOrigenDe,
  estiloDeClip,
} from "@/lib/ediciones";

let db: Database.Database;
let ids: { marca_id: string; persona_id: string };
const T = "2026-12-01T00:00:00Z";

beforeEach(() => {
  ({ db } = prepararApp());
  const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
  ids = { marca_id: c.marca.id, persona_id: c.persona.id };
});

function clip(marca_id = ids.marca_id): string {
  const b = nuevoId(), k = nuevoId();
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?)").run(b, marca_id, ids.persona_id, T, T);
  db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, ruta, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 0, 30, 'clips/x.mp4', ?, ?)").run(k, marca_id, ids.persona_id, b, T, T);
  return k;
}

function estilo(): string {
  const id = nuevoId();
  db.prepare("INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, creado_en, actualizado_en) VALUES (?, ?, ?, 'Maestría', 'estilos/x', 'reelkit', 'validado', ?, ?)").run(id, ids.marca_id, ids.persona_id, T, T);
  return id;
}

const nueva = (clip_origen_id: string, extra: Partial<Parameters<typeof crearEdicion>[1]> = {}) => {
  const id = extra.id ?? nuevoId();
  return crearEdicion(db, { ...ids, id, clip_origen_id, carpeta: `ediciones/${id}`, origen: "estilo", ...extra });
};

describe("crearEdicion", () => {
  it("numera 1, 2, 3… por clip original, empieza en cola y guarda carpeta, origen, estilo y trabajo", () => {
    const k = clip(), otro = clip(), e = estilo();
    const a = nueva(k, { estilo_id: e });
    const b = nueva(k);
    const c = nueva(otro);
    expect([a.numero, b.numero, c.numero]).toEqual([1, 2, 1]);
    expect(a).toMatchObject({ clip_origen_id: k, padre_id: null, estilo_id: e, carpeta: `ediciones/${a.id}`, origen: "estilo", estado: "en_cola", clip_id: null, trabajo_id: null, eliminado_en: null });
    expect(a.creado_en).toBe(a.actualizado_en);
  });

  it("guarda el padre, los cambios (JSON) y el pedido; una borrada no deja reutilizar su número", () => {
    const k = clip();
    const a = nueva(k);
    db.prepare("UPDATE edicion SET eliminado_en = ? WHERE id = ?").run(T, a.id);
    const b = nueva(k, { padre_id: a.id, origen: "chat", cambios: [{ op: "poner", clave: "cta.keyword", valor: "GRATIS" }], pedido: "cambia la palabra" });
    expect(b.numero).toBe(2);
    expect(b).toMatchObject({ padre_id: a.id, origen: "chat", pedido: "cambia la palabra" });
    expect(JSON.parse(b.cambios_json!)).toEqual([{ op: "poner", clave: "cta.keyword", valor: "GRATIS" }]);
  });
});

describe("leer y marcar", () => {
  it("obtenerEdicion filtra por marca y no devuelve las borradas", () => {
    const a = nueva(clip());
    expect(obtenerEdicion(db, ids.marca_id, a.id)?.id).toBe(a.id);
    expect(obtenerEdicion(db, "OTRA", a.id)).toBeNull();
    db.prepare("UPDATE edicion SET eliminado_en = ? WHERE id = ?").run(T, a.id);
    expect(obtenerEdicion(db, ids.marca_id, a.id)).toBeNull();
  });

  it("edicionDeTrabajo encuentra la edición de un trabajo; marcarEdicion cambia estado, clip, calidad y la fecha", () => {
    const k = clip(), salida = clip();
    const t = nuevoId();
    db.prepare("INSERT INTO trabajo (id, marca_id, persona_id, tipo, pesado, estado, entrada_json, creado_en, actualizado_en) VALUES (?, ?, ?, 'reelkit', 1, 'en_cola', '{}', ?, ?)").run(t, ids.marca_id, ids.persona_id, T, T);
    const a = nueva(k, { trabajo_id: t });
    expect(edicionDeTrabajo(db, ids.marca_id, t)?.id).toBe(a.id);
    expect(edicionDeTrabajo(db, "OTRA", t)).toBeNull();
    expect(edicionDeTrabajo(db, ids.marca_id, "NOEXISTE")).toBeNull();
    marcarEdicion(db, a.id, { estado: "hecha", clip_id: salida, calidad: { semaforo: "verde" } });
    const b = obtenerEdicion(db, ids.marca_id, a.id)!;
    expect(b).toMatchObject({ estado: "hecha", clip_id: salida });
    expect(JSON.parse(b.calidad_json!)).toEqual({ semaforo: "verde" });
    marcarEdicion(db, a.id, { estado: "fallida" });
    expect(obtenerEdicion(db, ids.marca_id, a.id)).toMatchObject({ estado: "fallida", clip_id: salida });
  });
});

describe("clipOrigenDe y estiloDeClip", () => {
  it("un clip recortado es su propio original; un clip editado lleva a su clip original y a su estilo", () => {
    const k = clip(), editado = clip(), e = estilo();
    const a = nueva(k, { estilo_id: e });
    marcarEdicion(db, a.id, { estado: "hecha", clip_id: editado });
    expect(clipOrigenDe(db, ids.marca_id, k)).toBe(k);
    expect(clipOrigenDe(db, ids.marca_id, editado)).toBe(k);
    expect(estiloDeClip(db, ids.marca_id, editado)).toBe(e);
    expect(estiloDeClip(db, ids.marca_id, k)).toBeNull();
    expect(estiloDeClip(db, "OTRA", editado)).toBeNull();
  });
});

describe("listarEdicionesDeClip", () => {
  it("devuelve el árbol por padre_id, en orden de número, solo de esa marca y sin las borradas", () => {
    const k = clip();
    const e1 = nueva(k);
    const e2 = nueva(k, { padre_id: e1.id, origen: "chat" });
    const e3 = nueva(k, { padre_id: e2.id, origen: "chat" });
    const e4 = nueva(k, { padre_id: e1.id, origen: "cambio_directo" });
    const e5 = nueva(k);
    const borrada = nueva(k);
    db.prepare("UPDATE edicion SET eliminado_en = ? WHERE id = ?").run(T, borrada.id);
    nueva(clip());
    const arbol = listarEdicionesDeClip(db, ids.marca_id, k);
    const forma = (n: { numero: number; hijas: unknown[] }): unknown => [n.numero, (n.hijas as { numero: number; hijas: unknown[] }[]).map(forma)];
    expect(arbol.map(forma)).toEqual([
      [1, [[2, [[3, []]]], [4, []]]],
      [5, []],
    ]);
    expect(arbol[0].id).toBe(e1.id);
    expect(arbol[0].hijas[0].hijas[0].id).toBe(e3.id);
    expect(arbol[0].hijas[1].id).toBe(e4.id);
    expect(arbol[1].id).toBe(e5.id);
    expect(listarEdicionesDeClip(db, "OTRA", k)).toEqual([]);
  });

  it("una edición cuyo padre está borrado queda en la raíz (no se pierde)", () => {
    const k = clip();
    const e1 = nueva(k);
    const e2 = nueva(k, { padre_id: e1.id, origen: "chat" });
    db.prepare("UPDATE edicion SET eliminado_en = ? WHERE id = ?").run(T, e1.id);
    expect(listarEdicionesDeClip(db, ids.marca_id, k).map((n) => n.id)).toEqual([e2.id]);
  });
});
