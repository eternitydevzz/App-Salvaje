// Pixabay como fuente de stock del B-roll (Pexels no le dio clave al dueño, 14-dic): la migración 0015 añade `pixabay`
// a los servicios de `conexion`, reconstruyendo la tabla con las mismas filas (como la 0013).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { crearCuenta } from "@/lib/sesion";
import { CARPETA_MIGRACIONES } from "../ayuda";

describe("migración 0015 · pixabay en conexion", () => {
  it("conserva las conexiones (también pexels y blender) y admite pixabay", () => {
    const antes = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-0015-"));
    for (const f of fs.readdirSync(CARPETA_MIGRACIONES).filter((f) => /^\d{4}_.+\.sql$/.test(f) && f < "0015")) fs.copyFileSync(path.join(CARPETA_MIGRACIONES, f), path.join(antes, f));
    const db = abrirBase(":memory:");
    aplicarMigraciones(db, antes);
    const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
    const T = "2026-12-01T00:00:00Z";
    for (const [id, s] of [["C1", "scrapecreators"], ["C2", "blender"]]) db.prepare("INSERT INTO conexion (id, marca_id, persona_id, servicio, estado, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 'probada', ?, ?)").run(id, c.marca.id, c.persona.id, s, T, T);
    expect(() => db.prepare("INSERT INTO conexion (id, marca_id, persona_id, servicio, creado_en, actualizado_en) VALUES ('C3', ?, ?, 'pixabay', ?, ?)").run(c.marca.id, c.persona.id, T, T)).toThrow(/CHECK/);
    expect(aplicarMigraciones(db, CARPETA_MIGRACIONES)).toContain("0015_conexion_pixabay.sql");
    expect(db.prepare("SELECT id, servicio, estado FROM conexion ORDER BY id").all()).toEqual([{ id: "C1", servicio: "scrapecreators", estado: "probada" }, { id: "C2", servicio: "blender", estado: "probada" }]);
    db.prepare("INSERT INTO conexion (id, marca_id, persona_id, servicio, creado_en, actualizado_en) VALUES ('C3', ?, ?, 'pixabay', ?, ?)").run(c.marca.id, c.persona.id, T, T);
    expect(() => db.prepare("INSERT INTO conexion (id, marca_id, persona_id, servicio, creado_en, actualizado_en) VALUES ('C4', ?, ?, 'pixabay', ?, ?)").run(c.marca.id, c.persona.id, T, T)).toThrow(/UNIQUE/);
    expect(db.pragma("foreign_key_check")).toEqual([]);
  });
});
