// Hallazgo 4 del ensayo R3-11: bruto.nombre (el nombre real del archivo subido), nullable para lo ya subido.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { crearCuenta } from "@/lib/sesion";
import { CARPETA_MIGRACIONES } from "../ayuda";

const T = "2026-12-01T00:00:00Z";

describe("migración 0006 (nombre del bruto)", () => {
  it("añade bruto.nombre vacío a lo ya subido sin perder filas", () => {
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-0006-"));
    for (const f of fs.readdirSync(CARPETA_MIGRACIONES).filter((f) => /^\d{4}_.+\.sql$/.test(f) && f < "0006")) {
      fs.copyFileSync(path.join(CARPETA_MIGRACIONES, f), path.join(carpeta, f));
    }
    const db = abrirBase(":memory:");
    aplicarMigraciones(db, carpeta);
    const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
    db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, ruta, creado_en, actualizado_en) VALUES ('B1', ?, ?, 'archivo', 'brutos/B1/original.mp4', ?, ?)").run(c.marca.id, c.persona.id, T, T);

    const nuevas = aplicarMigraciones(db, CARPETA_MIGRACIONES);
    expect(nuevas.some((n) => n.startsWith("0006_"))).toBe(true);
    expect(db.prepare("SELECT id, ruta, nombre FROM bruto").all()).toEqual([{ id: "B1", ruta: "brutos/B1/original.mp4", nombre: null }]);
    expect(db.pragma("foreign_key_check")).toEqual([]);
  });
});
