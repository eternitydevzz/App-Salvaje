// Revisión independiente de Versiones v2 (aa28774..6b5f866). Pruebas en ROJO que demuestran fallos; no arreglan nada.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { abrirBase } from "@/lib/base";
import { aplicarMigraciones } from "@/lib/migraciones";
import { crearCuenta } from "@/lib/sesion";
import { editableDe } from "@/lib/cambiar-edicion";
import { CARPETA_MIGRACIONES } from "../ayuda";

describe("revisión: migración 0012 con una carpeta de datos que contiene «ediciones/»", () => {
  it("el relleno no choca: cada trabajo viejo da su edición con el id de SU carpeta (ED1, ED2)", () => {
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-rev-0012-"));
    for (const f of fs.readdirSync(CARPETA_MIGRACIONES).filter((f) => /^\d{4}_.+\.sql$/.test(f) && f < "0012")) {
      fs.copyFileSync(path.join(CARPETA_MIGRACIONES, f), path.join(carpeta, f));
    }
    const db = abrirBase(":memory:");
    aplicarMigraciones(db, carpeta);
    const c = crearCuenta(db, "ana@ejemplo.com", "contrasena-larga");
    const m = c.marca.id, p = c.persona.id, T = "2026-12-01T00:00:00Z";
    db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES ('B1', ?, ?, 'archivo', ?, ?)").run(m, p, T, T);
    db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, ruta, creado_en, actualizado_en) VALUES ('K1', ?, ?, 'B1', 10, 40, 'clips/K1.mp4', ?, ?)").run(m, p, T, T);
    // La persona guarda sus datos en una carpeta suya llamada «Mis ediciones/» (MCLIPS_DATOS).
    const DATOS = "/Users/ana/Mis ediciones/datos";
    for (const [id, ed] of [["T1", "ED1"], ["T2", "ED2"]]) {
      const entrada = { entradas: { spec: `${DATOS}/ediciones/${ed}/spec.json` }, opciones: {}, dominio: { clip_id: "K1" } };
      db.prepare("INSERT INTO trabajo (id, marca_id, persona_id, tipo, pesado, estado, entrada_json, resultado_json, creado_en, actualizado_en) VALUES (?, ?, ?, 'reelkit', 1, 'fallido', ?, '{}', ?, ?)").run(
        id, m, p, JSON.stringify(entrada), T, T,
      );
    }
    // Hoy: instr() encuentra el PRIMER «ediciones/» (el de «Mis ediciones/») → las dos filas sacan id «datos» y la
    // migración entera falla con UNIQUE constraint (la app no arranca).
    expect(() => aplicarMigraciones(db, CARPETA_MIGRACIONES)).not.toThrow();
    expect(db.prepare("SELECT id, carpeta FROM edicion ORDER BY numero").all()).toEqual([
      { id: "ED1", carpeta: "ediciones/ED1" },
      { id: "ED2", carpeta: "ediciones/ED2" },
    ]);
  });
});

describe("revisión: GET /api/ediciones/:id · editable['captions.replace'] (contrato regla 54)", () => {
  it("es una lista de pares { de, a }, como dice el contrato", () => {
    const e = editableDe({ captions: { replace: [["ke", "que"]] } }, 1.08);
    expect(e["captions.replace"]).toEqual([{ de: "ke", a: "que" }]);
  });
});


describe("editableDe: música de la marca (diseño 2026-12-14, parte B)", () => {
  it("trae la pista y el volumen en %, o null sin música", () => {
    expect(editableDe({ music: { pista: "P1", src: "assets/music.m4a", bed: 0.25, intro: 0.25, media_start: 0 } }, 1.08)).toMatchObject({ "musica.pista": "P1", "musica.volumen": 25 });
    expect(editableDe({}, 1.08)).toMatchObject({ "musica.pista": null, "musica.volumen": null });
  });
});
