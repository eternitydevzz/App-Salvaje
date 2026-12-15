// F7 (V2-FR-060): migración 0027. El estilo local gana su carpeta del menú, de dónde viene (local o central) y, si está
// publicado o bajado del central, el id y la versión de estilo_publicado. Los estilos que ya hay van a «Viral».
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

describe("migración 0027 (carpetas de estilos y estilos del central)", () => {
  it("añade carpeta_menu, origen, publicado_id y publicado_version sin perder estilos", () => {
    const db = baseAntesDe("0027");
    const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
    db.prepare("INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, creado_en, actualizado_en) VALUES ('E1', ?, ?, 'Uno', 'estilos/E1', 'reelkit', 'validado', ?, ?)").run(
      c.marca.id,
      c.persona.id,
      T,
      T,
    );
    const nuevas = aplicarMigraciones(db, CARPETA_MIGRACIONES);
    expect(nuevas.some((n) => n.startsWith("0027_"))).toBe(true);
    const f = db.prepare("SELECT nombre, carpeta_menu, origen, publicado_id, publicado_version FROM estilo WHERE id = 'E1'").get();
    expect(f).toEqual({ nombre: "Uno", carpeta_menu: "Viral", origen: "local", publicado_id: null, publicado_version: null });
    expect(() => db.prepare("UPDATE estilo SET origen = 'otro' WHERE id = 'E1'").run()).toThrow();
  });
});
