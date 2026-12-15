// GET /api/estilos/:id/video (contrato, regla 49; pedido por el dueño el 2026-12-11): el vídeo con el que se ve un estilo en su
// ficha: el render de la prueba (prueba.mp4), que enseña el estilo puesto. Sin él, 404 (la ficha se queda con su nombre).
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as video from "@/app/api/estilos/[id]/video/route";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;
const T = "2026-12-01T00:00:00Z";

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
});

function estilo(archivos: Record<string, string>, eliminado = false): string {
  const id = nuevoId();
  const rel = `estilos/${id}`;
  fs.mkdirSync(path.join(datos, rel), { recursive: true });
  for (const [nombre, contenido] of Object.entries(archivos)) fs.writeFileSync(path.join(datos, rel, nombre), contenido);
  const m = (db.prepare("SELECT id FROM marca").get() as { id: string }).id;
  const p = (db.prepare("SELECT id FROM persona").get() as { id: string }).id;
  db.prepare("INSERT INTO estilo (id, marca_id, persona_id, nombre, carpeta, motor, estado, creado_en, actualizado_en, eliminado_en) VALUES (?, ?, ?, ?, ?, 'reelkit', 'validado', ?, ?, ?)").run(id, m, p, `E${id}`, rel, T, T, eliminado ? T : null);
  return id;
}
const pedir = (id: string, opciones: { rango?: string; sinSesion?: boolean } = {}) => {
  const req = peticion("GET", `/api/estilos/${id}/video`, opciones.sinSesion ? {} : { cookie });
  if (opciones.rango) req.headers.set("range", opciones.rango);
  return video.GET(req, params({ id }));
};

describe("GET /api/estilos/:id/video", () => {
  it("da la prueba renderizada (con el estilo puesto); la muestra sola no, porque no enseña el estilo", async () => {
    const r1 = await pedir(estilo({ "muestra.mp4": "MUESTRA", "prueba.mp4": "PRUEBA" }));
    expect(r1.status).toBe(200);
    expect(r1.headers.get("content-type")).toBe("video/mp4");
    expect(await r1.text()).toBe("PRUEBA");
    // Ensayo del dueño (11-dic): con la muestra, dos estilos distintos se veían iguales.
    const soloMuestra = await pedir(estilo({ "muestra.mp4": "MUESTRA" }));
    expect(soloMuestra.status).toBe(404);
    expect((await soloMuestra.json()).error.codigo).toBe("archivo_falta");
  });

  it("admite Range (206) para que el navegador lea solo el principio", async () => {
    const r = await pedir(estilo({ "prueba.mp4": "0123456789" }), { rango: "bytes=0-3" });
    expect(r.status).toBe(206);
    expect(r.headers.get("content-range")).toBe("bytes 0-3/10");
    expect(await r.text()).toBe("0123");
  });

  it("404 sin vídeo (el estilo de serie), si no existe, si está borrado o es de otra marca; 401 sin sesión", async () => {
    const sinVideo = await pedir(estilo({ "spec.json": "{}" }));
    expect(sinVideo.status).toBe(404);
    expect((await sinVideo.json()).error.codigo).toBe("archivo_falta");
    expect((await pedir("NO")).status).toBe(404);
    expect((await pedir(estilo({ "prueba.mp4": "M" }, true))).status).toBe(404);
    expect((await pedir(estilo({ "prueba.mp4": "M" }), { sinSesion: true })).status).toBe(401);
  });
});
