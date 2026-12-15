// Música de la marca (diseño 2026-12-14, parte B): la migración 0014 crea `pista_musica` (tabla propia, no `archivo_marca`).
import { describe, it, expect } from "vitest";
import { baseDePrueba } from "../ayuda";
import { crearCuenta } from "@/lib/sesion";

describe("migración 0014 (pistas de música de la marca)", () => {
  it("crea pista_musica con sus columnas y el índice por marca", () => {
    const db = baseDePrueba();
    const cols = (db.prepare("PRAGMA table_info(pista_musica)").all() as { name: string; notnull: number }[]);
    expect(cols.map((c) => c.name)).toEqual(["id", "marca_id", "persona_id", "nombre", "ruta", "duracion_s", "creado_en", "actualizado_en", "eliminado_en"]);
    const obligatorias = cols.filter((c) => c.notnull === 1).map((c) => c.name);
    expect(obligatorias).toEqual(["marca_id", "persona_id", "nombre", "ruta", "duracion_s", "creado_en", "actualizado_en"]);
    const indices = (db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='pista_musica' AND sql IS NOT NULL").all() as { name: string }[]).map((i) => i.name);
    expect(indices).toContain("pista_musica_marca");
  });

  it("guarda una pista ligada a su marca y persona (claves foráneas)", () => {
    const db = baseDePrueba();
    const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
    const T = "2026-12-14T00:00:00Z";
    db.prepare("INSERT INTO pista_musica (id, marca_id, persona_id, nombre, ruta, duracion_s, creado_en, actualizado_en) VALUES ('P1', ?, ?, 'Lo-fi', 'marca/musica/P1.mp3', 30.5, ?, ?)").run(c.marca.id, c.persona.id, T, T);
    expect(db.prepare("SELECT nombre, duracion_s FROM pista_musica").get()).toEqual({ nombre: "Lo-fi", duracion_s: 30.5 });
    db.pragma("foreign_keys = ON");
    expect(() => db.prepare("INSERT INTO pista_musica (id, marca_id, persona_id, nombre, ruta, duracion_s, creado_en, actualizado_en) VALUES ('P2', 'X', 'Y', 'a', 'b', 1, ?, ?)").run(T, T)).toThrow();
  });
});
