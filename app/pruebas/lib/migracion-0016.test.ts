// Carruseles (F7, 14-dic): la migración 0016 añade a `carrusel` lo que pide el motor de Carrusel Creator Pro y crea
// `marca_carrusel` (kit de marca del carrusel). Diseño docs/superpowers/specs/2026-12-14-carruseles-design.md §2.
import { describe, it, expect } from "vitest";
import { abrirBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { crearCuenta } from "@/lib/sesion";
import { CARPETA_MIGRACIONES } from "../ayuda";

describe("migración 0016 · carruseles", () => {
  it("carrusel con nombre, título, fase y textos; marca_carrusel 1–1 con marca", () => {
    const db = abrirBase(":memory:");
    expect(aplicarMigraciones(db, CARPETA_MIGRACIONES)).toContain("0016_carruseles.sql");
    const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
    const T = "2026-12-14T00:00:00Z";
    db.prepare("INSERT INTO carrusel (id, marca_id, persona_id, origen, nombre, titulo, creado_en, actualizado_en) VALUES ('K1', ?, ?, 'guion', 'c_k1', 'Mi carrusel', ?, ?)").run(c.marca.id, c.persona.id, T, T);
    expect(db.prepare("SELECT fase, fondo, slides, cta, descripcion, variaciones_json, enlace_origen, trabajo_id FROM carrusel").get()).toEqual({
      fase: "ficha", fondo: "oscuro", slides: 0, cta: "", descripcion: null, variaciones_json: "[]", enlace_origen: null, trabajo_id: null,
    });
    expect(() => db.prepare("UPDATE carrusel SET fase = 'rara'").run()).toThrow(/CHECK/);
    expect(() => db.prepare("UPDATE carrusel SET fondo = 'gris'").run()).toThrow(/CHECK/);
    expect(() => db.prepare("INSERT INTO carrusel (id, marca_id, persona_id, origen, nombre, titulo, creado_en, actualizado_en) VALUES ('K2', ?, ?, 'guion', 'c_k1', 'Otro', ?, ?)").run(c.marca.id, c.persona.id, T, T)).toThrow(/UNIQUE/);
    db.prepare("INSERT INTO marca_carrusel (id, marca_id, persona_id, creado_en, actualizado_en) VALUES ('MC1', ?, ?, ?, ?)").run(c.marca.id, c.persona.id, T, T);
    expect(db.prepare("SELECT handle, azul, angulo, ropa, tope_imagenes_dia, fotos_json, estilos_json FROM marca_carrusel").get()).toEqual({
      handle: "", azul: "#1A79FB", angulo: "", ropa: "", tope_imagenes_dia: 60, fotos_json: "[]", estilos_json: "[]",
    });
    expect(() => db.prepare("INSERT INTO marca_carrusel (id, marca_id, persona_id, creado_en, actualizado_en) VALUES ('MC2', ?, ?, ?, ?)").run(c.marca.id, c.persona.id, T, T)).toThrow(/UNIQUE/);
    expect(db.pragma("foreign_key_check")).toEqual([]);
  });
});
