// FR-040: ubicacion.persona_id (migración 0018, diseño 2026-12-14-fr040-fr016). Las filas que ya hay toman la persona de la v1.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { crearCuenta } from "@/lib/sesion";
import { CARPETA_MIGRACIONES } from "../ayuda";

const T = "2026-12-01T00:00:00Z";

function baseAntesDe(numero: string) {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), `mclips-${numero}-`));
  for (const f of fs.readdirSync(CARPETA_MIGRACIONES).filter((f) => /^\d{4}_.+\.sql$/.test(f) && f < numero)) {
    fs.copyFileSync(path.join(CARPETA_MIGRACIONES, f), path.join(carpeta, f));
  }
  const db = abrirBase(":memory:");
  aplicarMigraciones(db, carpeta);
  return db;
}

describe("migración 0018 (ubicacion.persona_id, FR-040)", () => {
  it("añade persona_id (admite vacío) y rellena lo que ya hay con la persona de la v1, sin perder filas", () => {
    const db = baseAntesDe("0018");
    const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
    const u = db.prepare(
      "INSERT INTO ubicacion (id, marca_id, ciudad, pais, latitud, longitud, creado_en, actualizado_en, eliminado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    );
    u.run("U1", c.marca.id, "Valencia", "España", 39.47, -0.38, T, T, null);
    u.run("U2", null, "Mazatlán", "México", 23.2, -106.4, T, T, "2026-12-02T00:00:00Z");
    const antes = db.prepare("SELECT * FROM ubicacion ORDER BY id").all();

    const nuevas = aplicarMigraciones(db, CARPETA_MIGRACIONES);
    expect(nuevas.some((n) => n.startsWith("0018_"))).toBe(true);
    const col = (db.pragma("table_info(ubicacion)") as { name: string; notnull: number }[]).find((x) => x.name === "persona_id");
    expect(col).toBeDefined();
    expect(col!.notnull).toBe(0);
    const despues = (db.prepare("SELECT * FROM ubicacion ORDER BY id").all() as Record<string, unknown>[]).map(({ persona_id, ...resto }) => {
      expect(persona_id).toBe(c.persona.id);
      return resto;
    });
    expect(despues).toEqual(antes);
    expect(db.pragma("foreign_key_check")).toEqual([]);
  });

  it("sin ninguna persona, las ubicaciones quedan con persona_id vacío y la migración no falla", () => {
    const db = baseAntesDe("0018");
    db.prepare("INSERT INTO ubicacion (id, ciudad, pais, creado_en, actualizado_en) VALUES ('U1', 'X', 'Y', ?, ?)").run(T, T);
    aplicarMigraciones(db, CARPETA_MIGRACIONES);
    expect(db.prepare("SELECT persona_id FROM ubicacion").all()).toEqual([{ persona_id: null }]);
  });
});
