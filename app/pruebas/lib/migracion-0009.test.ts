// Hallazgo 7 del recorrido del 12-dic: la migración 0009 añade error_app.codigo (vacío en lo ya registrado).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { crearCuenta } from "@/lib/sesion";
import { CARPETA_MIGRACIONES } from "../ayuda";

const T = "2026-12-01T00:00:00Z";

describe("migración 0009 (nombre del tabla de sesiones)", () => {
  it("añade error_app.codigo vacío sin tocar lo que había", () => {
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-0009-"));
    for (const f of fs.readdirSync(CARPETA_MIGRACIONES).filter((f) => /^\d{4}_.+\.sql$/.test(f) && f < "0009")) {
      fs.copyFileSync(path.join(CARPETA_MIGRACIONES, f), path.join(carpeta, f));
    }
    const db = abrirBase(":memory:");
    aplicarMigraciones(db, carpeta);
    const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
    db.prepare("INSERT INTO archivo_marca (id, marca_id, persona_id, tipo, ruta, texto_extraido, creado_en, actualizado_en) VALUES ('A1', ?, ?, 'oferta', 'marca/A1.pdf', 'x', ?, ?)").run(c.marca.id, c.persona.id, T, T);

    const nuevas = aplicarMigraciones(db, CARPETA_MIGRACIONES);
    expect(nuevas.some((n) => n.startsWith("0009_"))).toBe(true);
    expect(db.prepare("SELECT id, ruta FROM archivo_marca").all()).toEqual([{ id: "A1", ruta: "marca/A1.pdf" }]);
    expect((db.pragma("table_info(error_app)") as { name: string }[]).some((c) => c.name === "codigo")).toBe(true);
    expect(db.pragma("foreign_key_check")).toEqual([]);
  });
});
