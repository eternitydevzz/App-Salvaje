// Hallazgo 1 del ensayo real R3-11 (12-dic): la migración 0010 añade publicacion.retirada_en (vacío en lo ya publicado).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { crearCuenta } from "@/lib/sesion";
import { CARPETA_MIGRACIONES } from "../ayuda";

const T = "2026-12-01T00:00:00Z";

describe("migración 0010 (Reel retirado de la plataforma)", () => {
  it("añade publicacion.retirada_en vacío sin tocar las publicaciones que había", () => {
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-0010-"));
    for (const f of fs.readdirSync(CARPETA_MIGRACIONES).filter((f) => /^\d{4}_.+\.sql$/.test(f) && f < "0010")) {
      fs.copyFileSync(path.join(CARPETA_MIGRACIONES, f), path.join(carpeta, f));
    }
    const db = abrirBase(":memory:");
    aplicarMigraciones(db, carpeta);
    const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
    db.prepare("INSERT INTO cuenta_social (id, marca_id, persona_id, red, usuario, zernio_cuenta_id, creado_en, actualizado_en) VALUES ('C1', ?, ?, 'instagram', 'x', 'Z1', ?, ?)").run(c.marca.id, c.persona.id, T, T);
    db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES ('B1', ?, ?, 'archivo', ?, ?)").run(c.marca.id, c.persona.id, T, T);
    db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, creado_en, actualizado_en) VALUES ('K1', ?, ?, 'B1', 0, 30, ?, ?)").run(c.marca.id, c.persona.id, T, T);
    db.prepare("INSERT INTO version (id, marca_id, persona_id, clip_id, formato, limpio, creado_en, actualizado_en) VALUES ('V1', ?, ?, 'K1', 'base', 1, ?, ?)").run(c.marca.id, c.persona.id, T, T);
    db.prepare("INSERT INTO publicacion (id, marca_id, persona_id, version_id, cuenta_social_id, tipo, estado, zernio_post_id, publicada_en, creado_en, actualizado_en) VALUES ('P1', ?, ?, 'V1', 'C1', 'normal', 'publicada', 'ZP', ?, ?, ?)").run(c.marca.id, c.persona.id, T, T, T);

    const nuevas = aplicarMigraciones(db, CARPETA_MIGRACIONES);
    expect(nuevas.some((n) => n.startsWith("0010_"))).toBe(true);
    expect(db.prepare("SELECT id, estado, retirada_en FROM publicacion").all()).toEqual([{ id: "P1", estado: "publicada", retirada_en: null }]);
    expect(db.pragma("foreign_key_check")).toEqual([]);
  });
});
