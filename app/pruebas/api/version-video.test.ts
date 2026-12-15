// GET /api/versiones/:id/video (contrato, regla 18): el mp4 de una versión, para verlo en la vista previa de Publicar.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as video from "@/app/api/versiones/[id]/video/route";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
const T = "2026-12-01T00:00:00Z";
const BYTES = Buffer.from("0123456789abcdefghij"); // 20 bytes que hacen de vídeo

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
});

function versionCon(ruta: string, opciones: { escribir?: boolean; eliminada?: boolean } = {}): string {
  const bruto = nuevoId(), clip = nuevoId(), id = nuevoId();
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?)").run(bruto, ids.marca_id, ids.persona_id, T, T);
  db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, ruta, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 0, 10, 'clips/x.mp4', ?, ?)").run(clip, ids.marca_id, ids.persona_id, bruto, T, T);
  db.prepare("INSERT INTO version (id, marca_id, persona_id, clip_id, formato, ruta, limpio, creado_en, actualizado_en, eliminado_en) VALUES (?, ?, ?, ?, 'vertical_completo', ?, 1, ?, ?, ?)").run(
    id, ids.marca_id, ids.persona_id, clip, ruta, T, T, opciones.eliminada ? T : null,
  );
  if (opciones.escribir !== false) {
    const abs = path.join(datos, ruta);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, BYTES);
  }
  return id;
}

async function pedir(id: string, opciones: { rango?: string; sinSesion?: boolean } = {}): Promise<Response> {
  const req = peticion("GET", `/api/versiones/${id}/video`, opciones.sinSesion ? {} : { cookie });
  if (opciones.rango) req.headers.set("range", opciones.rango);
  return video.GET(req, params({ id }));
}

describe("GET /api/versiones/:id/video", () => {
  it("devuelve el archivo entero como video/mp4 y anuncia que admite rangos", async () => {
    const r = await pedir(versionCon("versiones/v1.mp4"));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("video/mp4");
    expect(r.headers.get("accept-ranges")).toBe("bytes");
    expect(r.headers.get("content-length")).toBe("20");
    expect(Buffer.from(await r.arrayBuffer())).toEqual(BYTES);
  });

  it("con Range devuelve 206 y solo ese trozo (para poder avanzar en el vídeo)", async () => {
    const id = versionCon("versiones/v2.mp4");
    const r = await pedir(id, { rango: "bytes=5-9" });
    expect(r.status).toBe(206);
    expect(r.headers.get("content-range")).toBe("bytes 5-9/20");
    expect(Buffer.from(await r.arrayBuffer()).toString()).toBe("56789");
    const abierto = await pedir(id, { rango: "bytes=15-" });
    expect(abierto.status).toBe(206);
    expect(Buffer.from(await abierto.arrayBuffer()).toString()).toBe("fghij");
  });

  it("416 si el rango cae fuera del archivo", async () => {
    const r = await pedir(versionCon("versiones/v3.mp4"), { rango: "bytes=50-60" });
    expect(r.status).toBe(416);
    expect(r.headers.get("content-range")).toBe("bytes */20");
  });

  it("401 sin sesión; 404 si la versión no existe o está borrada", async () => {
    expect((await pedir(versionCon("versiones/v4.mp4"), { sinSesion: true })).status).toBe(401);
    expect((await pedir("NOEXISTE")).status).toBe(404);
    expect((await pedir(versionCon("versiones/v5.mp4", { eliminada: true }))).status).toBe(404);
  });

  it("si el navegador corta la descarga a medias (pausa y salto en el vídeo), el servidor no deja excepciones sin capturar", async () => {
    // Pasada b) del 2026-12-11: con Readable.toWeb, pull() → resume() en el siguiente tick; si el corte llega entre medias,
    // el trozo que había en el búfer se emitía sobre un controlador cerrado (ERR_INVALID_STATE, uncaughtException).
    const id = versionCon("versiones/grande.mp4", { escribir: false });
    const abs = path.join(datos, "versiones/grande.mp4");
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, Buffer.alloc(1024 * 1024, 7)); // 1 MB: más que el búfer de lectura, para que quede algo esperando
    const sinCapturar: unknown[] = [];
    const anotar = (e: unknown) => sinCapturar.push(e);
    process.prependListener("uncaughtException", anotar);
    try {
      for (const rango of [undefined, "bytes=0-", "bytes=1000-"]) {
        const r = await pedir(id, { rango });
        const lector = r.body!.getReader();
        await new Promise((f) => setTimeout(f, 100)); // el servidor llena su búfer y espera (contrapresión)
        void lector.read();
        void lector.cancel(); // el corte llega en el mismo tick
        await new Promise((f) => setTimeout(f, 200));
      }
    } finally {
      process.removeListener("uncaughtException", anotar);
    }
    expect(sinCapturar).toEqual([]);
  });

  it("404 archivo_falta si el archivo no está o la ruta sale de la carpeta de datos", async () => {
    const falta = await pedir(versionCon("versiones/no-esta.mp4", { escribir: false }));
    expect(falta.status).toBe(404);
    expect((await falta.json()).error.codigo).toBe("archivo_falta");
    fs.writeFileSync(path.join(path.dirname(datos), "fuera.mp4"), BYTES);
    expect((await pedir(versionCon("../fuera.mp4", { escribir: false }))).status).toBe(404);
  });
});
