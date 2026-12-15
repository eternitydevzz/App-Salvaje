// Diseño 2026-12-14 broll §4: la migración 0013 añade `pexels` (B-roll de stock) y `blender` (3D por MCP) a los
// servicios de `conexion`. SQLite no cambia un CHECK en su sitio: se reconstruye la tabla con las mismas filas.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { crearCuenta } from "@/lib/sesion";
import { CARPETA_MIGRACIONES } from "../ayuda";

describe("migración 0013 · pexels y blender en conexion", () => {
  it("conserva las conexiones de antes y admite los servicios nuevos (y el índice único sigue)", () => {
    const antes = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-0013-"));
    for (const f of fs.readdirSync(CARPETA_MIGRACIONES).filter((f) => /^\d{4}_.+\.sql$/.test(f) && f < "0013")) fs.copyFileSync(path.join(CARPETA_MIGRACIONES, f), path.join(antes, f));
    const db = abrirBase(":memory:");
    aplicarMigraciones(db, antes);
    const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
    const T = "2026-12-01T00:00:00Z";
    db.prepare("INSERT INTO conexion (id, marca_id, persona_id, servicio, estado, secreto_cifrado, creado_en, actualizado_en) VALUES ('C1', ?, ?, 'scrapecreators', 'probada', 'cifrado', ?, ?)").run(c.marca.id, c.persona.id, T, T);
    expect(() => db.prepare("INSERT INTO conexion (id, marca_id, persona_id, servicio, creado_en, actualizado_en) VALUES ('C2', ?, ?, 'pexels', ?, ?)").run(c.marca.id, c.persona.id, T, T)).toThrow(/CHECK/);

    // La 0013 entra la primera; detrás pueden venir otras (la 0014 de la música).
    expect(aplicarMigraciones(db, CARPETA_MIGRACIONES)[0]).toBe("0013_conexion_pexels_blender.sql");
    expect(db.prepare("SELECT id, servicio, estado, secreto_cifrado FROM conexion").all()).toEqual([{ id: "C1", servicio: "scrapecreators", estado: "probada", secreto_cifrado: "cifrado" }]);
    for (const [id, s] of [["C2", "pexels"], ["C3", "blender"]]) db.prepare("INSERT INTO conexion (id, marca_id, persona_id, servicio, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?)").run(id, c.marca.id, c.persona.id, s, T, T);
    expect(() => db.prepare("INSERT INTO conexion (id, marca_id, persona_id, servicio, creado_en, actualizado_en) VALUES ('C4', ?, ?, 'pexels', ?, ?)").run(c.marca.id, c.persona.id, T, T)).toThrow(/UNIQUE/);
    expect(db.pragma("foreign_key_check")).toEqual([]);
  });
});
