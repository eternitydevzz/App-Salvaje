// Regla 8 cambiada el 2026-12-12: la migración 0008 crea la tabla `sesion` (sesiones que sobreviven a un reinicio).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { crearCuenta } from "@/lib/sesion";
import { CARPETA_MIGRACIONES } from "../ayuda";

const T = "2026-12-01T00:00:00Z";

describe("migración 0008 (nombre del tabla de sesiones)", () => {
  it("crea la tabla sesion vacía sin tocar lo que había", () => {
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-0008-"));
    for (const f of fs.readdirSync(CARPETA_MIGRACIONES).filter((f) => /^\d{4}_.+\.sql$/.test(f) && f < "0008")) {
      fs.copyFileSync(path.join(CARPETA_MIGRACIONES, f), path.join(carpeta, f));
    }
    const db = abrirBase(":memory:");
    aplicarMigraciones(db, carpeta);
    const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
    db.prepare("INSERT INTO archivo_marca (id, marca_id, persona_id, tipo, ruta, texto_extraido, creado_en, actualizado_en) VALUES ('A1', ?, ?, 'oferta', 'marca/A1.pdf', 'x', ?, ?)").run(c.marca.id, c.persona.id, T, T);

    const nuevas = aplicarMigraciones(db, CARPETA_MIGRACIONES);
    expect(nuevas.some((n) => n.startsWith("0008_"))).toBe(true);
    expect(db.prepare("SELECT id, ruta FROM archivo_marca").all()).toEqual([{ id: "A1", ruta: "marca/A1.pdf" }]);
    expect(db.prepare("SELECT COUNT(*) n FROM sesion").get()).toEqual({ n: 0 });
    const columnas = (db.pragma("table_info(sesion)") as { name: string }[]).map((c) => c.name).sort();
    expect(columnas).toEqual(["actualizado_en", "caduca_en", "creado_en", "eliminado_en", "huella", "id", "marca_id", "persona_id"]);
    expect(db.pragma("foreign_key_check")).toEqual([]);
  });
});
