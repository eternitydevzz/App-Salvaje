// Revisión independiente de Versiones v2: H45 «una edición en curso por clip ORIGINAL». POST /api/ediciones/:id/cambios
// y /chat miran todas las ediciones del clip original (edicionEnCursoDeOrigen), pero POST /api/clips/:id/editar sigue
// mirando solo los trabajos cuyo dominio.clip_id es el clip que se edita (edicionEnCurso). Prueba en ROJO.
import { describe, it, expect, beforeEach, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as editar from "@/app/api/clips/[id]/editar/route";
import { crearEdicion } from "@/lib/ediciones";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

vi.setConfig({ testTimeout: 90_000 }); // cola real con el kit falso: con el Mac cargado pasaba de 30 s

let db: Database.Database;
let datos: string;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
const T = "2026-12-01T00:00:00Z";

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  // Kit que no hace nada: el trabajo que encole «editar» (si lo encola) falla sin tocar nada de fuera.
  const kit = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-rev-kit-"));
  fs.writeFileSync(path.join(kit, "reelkit.py"), "import sys\nsys.exit('kit de prueba')\n");
  process.env.MCLIPS_REELKIT = kit;
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
});

function video(relativa: string): string {
  const destino = path.join(datos, relativa);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=320x180:rate=15", "-f", "lavfi", "-i", "sine=frequency=440", "-t", "2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", destino]);
  return relativa;
}

describe("revisión H45: editar un clip ya editado mientras otra edición del MISMO original renderiza", () => {
  it("POST /api/clips/<editado>/editar → 409 edicion_en_curso (hoy: 202 y dos ediciones del original a la vez)", async () => {
    const bruto = nuevoId(), original = nuevoId(), editado = nuevoId();
    const tr = `brutos/${bruto}/transcripcion.json`;
    fs.mkdirSync(path.join(datos, `brutos/${bruto}`), { recursive: true });
    fs.writeFileSync(path.join(datos, tr), JSON.stringify({ idioma: "es", palabras: [{ texto: "hola", inicio: 10.5, fin: 11.0 }] }));
    db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, ruta, transcripcion_ruta, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?, ?, ?)").run(bruto, ids.marca_id, ids.persona_id, `brutos/${bruto}/original.mp4`, tr, T, T);
    for (const k of [original, editado]) {
      db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, ruta, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 10, 16, ?, ?, ?)").run(k, ids.marca_id, ids.persona_id, bruto, video(`clips/${k}.mp4`), T, T);
    }
    const estilo = nuevoId();
    fs.mkdirSync(path.join(datos, `estilos/${estilo}`), { recursive: true });
    fs.writeFileSync(path.join(datos, `estilos/${estilo}/spec.json`), JSON.stringify({ scenes: [] }));
    db.prepare("INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, creado_en, actualizado_en) VALUES (?, ?, ?, 'Maestría', ?, 'reelkit', 'validado', ?, ?)").run(estilo, ids.marca_id, ids.persona_id, `estilos/${estilo}`, T, T);

    // Edición 1 (hecha): del original salió el clip editado.
    const e1 = nuevoId();
    crearEdicion(db, { ...ids, id: e1, clip_origen_id: original, carpeta: `ediciones/${e1}`, origen: "estilo", estilo_id: estilo, estado: "hecha" });
    db.prepare("UPDATE edicion SET clip_id = ? WHERE id = ?").run(editado, e1);

    // Edición 2 (hija por /cambios o /chat): su render de reelkit va sobre el ORIGINAL y está en curso.
    const t2 = nuevoId();
    db.prepare("INSERT INTO trabajo (id, marca_id, persona_id, tipo, pesado, estado, entrada_json, creado_en, actualizado_en) VALUES (?, ?, ?, 'reelkit', 1, 'en_curso', ?, ?, ?)").run(
      t2, ids.marca_id, ids.persona_id, JSON.stringify({ entradas: {}, opciones: {}, dominio: { clip_id: original } }), T, T,
    );
    const e2 = nuevoId();
    crearEdicion(db, { ...ids, id: e2, clip_origen_id: original, padre_id: e1, carpeta: `ediciones/${e2}`, origen: "chat", estilo_id: estilo, trabajo_id: t2, estado: "en_curso" });

    const r = await editar.POST(peticion("POST", `/api/clips/${editado}/editar`, { cookie, cuerpo: { estilo_id: estilo } }), params({ id: editado }));
    expect(r.status).toBe(409);
    expect((await r.json()).error.codigo).toBe("edicion_en_curso");
    expect((db.prepare("SELECT COUNT(*) AS n FROM edicion WHERE clip_origen_id = ? AND estado IN ('en_cola','en_curso')").get(original) as { n: number }).n).toBe(1);
  });
});
