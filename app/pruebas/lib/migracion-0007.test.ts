// Recorrido del 12-dic (informe 32 §9, hallazgo 3): archivo_marca.nombre, el nombre real del documento subido; vacío en lo ya subido.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { crearCuenta } from "@/lib/sesion";
import { CARPETA_MIGRACIONES } from "../ayuda";

const T = "2026-12-01T00:00:00Z";

describe("migración 0007 (nombre del documento de Mi marca)", () => {
  it("añade archivo_marca.nombre vacío a lo ya subido sin perder filas", () => {
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-0007-"));
    for (const f of fs.readdirSync(CARPETA_MIGRACIONES).filter((f) => /^\d{4}_.+\.sql$/.test(f) && f < "0007")) {
      fs.copyFileSync(path.join(CARPETA_MIGRACIONES, f), path.join(carpeta, f));
    }
    const db = abrirBase(":memory:");
    aplicarMigraciones(db, carpeta);
    const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
    db.prepare("INSERT INTO archivo_marca (id, marca_id, persona_id, tipo, ruta, texto_extraido, creado_en, actualizado_en) VALUES ('A1', ?, ?, 'oferta', 'marca/A1.pdf', 'x', ?, ?)").run(c.marca.id, c.persona.id, T, T);

    const nuevas = aplicarMigraciones(db, CARPETA_MIGRACIONES);
    expect(nuevas.some((n) => n.startsWith("0007_"))).toBe(true);
    expect(db.prepare("SELECT id, ruta, nombre FROM archivo_marca").all()).toEqual([{ id: "A1", ruta: "marca/A1.pdf", nombre: null }]);
    expect(db.pragma("foreign_key_check")).toEqual([]);
  });
});
