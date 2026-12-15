// Música de la marca (diseño 2026-12-14, parte B; contrato api-local.md, regla 55): GET/POST /api/marca/musica,
// DELETE /api/marca/musica/:id (borrado lógico) y GET /api/marca/musica/:id/audio (con Range). Todo por la marca de la
// sesión y sin rutas del disco. Audios de prueba hechos con ffmpeg (`-f lavfi -i sine`), sin red.
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as musica from "@/app/api/marca/musica/route";
import * as pista from "@/app/api/marca/musica/[id]/route";
import * as audio from "@/app/api/marca/musica/[id]/audio/route";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;
let MP3: Buffer, M4A: Buffer, WAV: Buffer;
beforeAll(() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-musica-api-"));
  const hacer = (nombre: string, extra: string[] = []) => {
    const ruta = path.join(dir, nombre);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=6", ...extra, ruta]);
    return fs.readFileSync(ruta);
  };
  MP3 = hacer("a.mp3");
  M4A = hacer("a.m4a", ["-c:a", "aac"]);
  WAV = hacer("a.wav");
});
beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
});

function subir(bytes: Buffer | null, nombre = "Lo-fi tranquilo.mp3", conCookie = true) {
  const form = new FormData();
  if (bytes) form.set("archivo", new File([new Uint8Array(bytes)], nombre));
  return musica.POST(new Request("http://127.0.0.1:3000/api/marca/musica", { method: "POST", headers: conCookie ? { cookie } : {}, body: form }));
}
const listar = (conCookie = true) => musica.GET(peticion("GET", "/api/marca/musica", conCookie ? { cookie } : {}));
const borrar = (id: string, conCookie = true) => pista.DELETE(peticion("DELETE", `/api/marca/musica/${id}`, conCookie ? { cookie } : {}), params({ id }));
const escuchar = (id: string, opciones: { rango?: string; sinSesion?: boolean } = {}) => {
  const req = peticion("GET", `/api/marca/musica/${id}/audio`, opciones.sinSesion ? {} : { cookie });
  if (opciones.rango) req.headers.set("range", opciones.rango);
  return audio.GET(req, params({ id }));
};
const tiposActividad = () => (db.prepare("SELECT tipo FROM actividad ORDER BY creado_en").all() as { tipo: string }[]).map((a) => a.tipo);
const ARCHIVOS = () => {
  const c = path.join(datos, "marca", "musica");
  return fs.existsSync(c) ? fs.readdirSync(c) : [];
};

function pistaDeOtraMarca(): string {
  const T = "2026-12-14T00:00:00Z";
  const otra = nuevoId();
  db.prepare("INSERT INTO marca (id, nombre, creado_en, actualizado_en) VALUES (?, 'Otra', ?, ?)").run(otra, T, T);
  const persona = (db.prepare("SELECT id FROM persona LIMIT 1").get() as { id: string }).id;
  const id = nuevoId();
  fs.mkdirSync(path.join(datos, "marca", "musica"), { recursive: true });
  fs.writeFileSync(path.join(datos, "marca", "musica", `${id}.mp3`), MP3);
  db.prepare("INSERT INTO pista_musica (id, marca_id, persona_id, nombre, ruta, duracion_s, creado_en, actualizado_en) VALUES (?, ?, ?, 'Ajena', ?, 6, ?, ?)").run(id, otra, persona, `marca/musica/${id}.mp3`, T, T);
  return id;
}

describe("POST /api/marca/musica", () => {
  it("guarda un MP3 en datos/marca/musica/<id>.mp3 y responde 201 con id, nombre, duración y fecha (sin ruta)", async () => {
    const r = await subir(MP3);
    expect(r.status).toBe(201);
    const p = await r.json();
    expect(Object.keys(p).sort()).toEqual(["creado_en", "duracion_s", "id", "nombre"]);
    expect(p.nombre).toBe("Lo-fi tranquilo");
    expect(p.duracion_s).toBeCloseTo(6, 0);
    expect(ARCHIVOS()).toEqual([`${p.id}.mp3`]);
    expect(fs.readFileSync(path.join(datos, "marca", "musica", `${p.id}.mp3`)).equals(MP3)).toBe(true);
    expect(tiposActividad()).toContain("marca.subir_musica");
  });

  it("acepta M4A y WAV por sus bytes, sin mirar la extensión", async () => {
    const a = await (await subir(M4A, "base.mp3")).json();
    const b = await (await subir(WAV, "sin-extension")).json();
    expect(ARCHIVOS().sort()).toEqual([`${a.id}.m4a`, `${b.id}.wav`].sort());
    expect(b.nombre).toBe("sin-extension");
  });

  it("400 bilingüe con campo si no es audio, si falta el archivo o no es multipart; no guarda nada", async () => {
    const r = await subir(Buffer.from("esto no es audio"), "falso.mp3");
    expect(r.status).toBe(400);
    const { error } = await r.json();
    expect([error.codigo, error.campo]).toEqual(["datos_invalidos", "archivo"]);
    expect(error.mensaje).toMatch(/MP3, M4A o WAV/);
    expect(error.mensaje_en).toMatch(/MP3, M4A or WAV/);
    const sin = await subir(null);
    expect(sin.status).toBe(400);
    expect((await sin.json()).error.mensaje_en).toBeTruthy();
    const json = await musica.POST(peticion("POST", "/api/marca/musica", { cookie, cuerpo: { archivo: "x" } }));
    expect(json.status).toBe(400);
    expect((await json.json()).error.mensaje_en).toBeTruthy();
    expect(ARCHIVOS()).toEqual([]);
    expect(db.prepare("SELECT count(*) AS n FROM pista_musica").get()).toEqual({ n: 0 });
  });

  it("413 por la cabecera Content-Length (> 30 MB) antes de leer el cuerpo; no guarda nada", async () => {
    let leido = false;
    const req = new Request("http://127.0.0.1:3000/api/marca/musica", { method: "POST", headers: { cookie, "content-length": String(32 * 1024 * 1024) }, body: "x" });
    const original = req.formData.bind(req);
    req.formData = async () => {
      leido = true;
      return original();
    };
    const r = await musica.POST(req);
    expect(r.status).toBe(413);
    expect((await r.json()).error).toMatchObject({ codigo: "archivo_demasiado_grande", campo: "archivo" });
    expect(leido).toBe(false);
  });
  it("401 sin sesión", async () => {
    expect((await subir(MP3, "a.mp3", false)).status).toBe(401);
    expect(ARCHIVOS()).toEqual([]);
  });
});

describe("GET /api/marca/musica", () => {
  it("lista las pistas vivas de la marca, la más nueva primero; sin las borradas ni las de otra marca, sin rutas", async () => {
    const a = await (await subir(MP3, "Primera.mp3")).json();
    await new Promise((r) => setTimeout(r, 5));
    const b = await (await subir(WAV, "Segunda.wav")).json();
    pistaDeOtraMarca();
    const r = await listar();
    expect(r.status).toBe(200);
    const { pistas } = await r.json();
    expect(pistas.map((p: { id: string }) => p.id)).toEqual([b.id, a.id]);
    expect(JSON.stringify(pistas)).not.toMatch(/marca\/musica|ruta/);
    await borrar(a.id);
    expect((await (await listar()).json()).pistas.map((p: { id: string }) => p.id)).toEqual([b.id]);
    expect(tiposActividad()).not.toContain("marca.listar_musica"); // un GET no se anota (regla 3)
  });

  it("401 sin sesión", async () => {
    expect((await listar(false)).status).toBe(401);
  });
});

describe("DELETE /api/marca/musica/:id", () => {
  it("borrado lógico: 200 con el id; el archivo se queda; otra vez, de otra marca o inexistente → 404", async () => {
    const p = await (await subir(MP3)).json();
    const r = await borrar(p.id);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ id: p.id, borrada: true });
    expect(db.prepare("SELECT eliminado_en IS NOT NULL AS b FROM pista_musica WHERE id = ?").get(p.id)).toEqual({ b: 1 });
    expect(ARCHIVOS()).toEqual([`${p.id}.mp3`]);
    for (const id of [p.id, pistaDeOtraMarca(), "NOEXISTE"]) {
      const x = await borrar(id);
      expect(x.status).toBe(404);
      const { error } = await x.json();
      expect(error.codigo).toBe("no_encontrado");
      expect(error.mensaje_en).toBeTruthy();
    }
    expect(tiposActividad()).toContain("marca.borrar_musica");
  });

  it("401 sin sesión", async () => {
    const p = await (await subir(MP3)).json();
    expect((await borrar(p.id, false)).status).toBe(401);
  });
});

describe("GET /api/marca/musica/:id/audio", () => {
  it("sirve el audio entero con su tipo (MP3, M4A, WAV) y acepta Range (206, 416)", async () => {
    const mp3 = await (await subir(MP3)).json();
    const r = await escuchar(mp3.id);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("audio/mpeg");
    expect(r.headers.get("accept-ranges")).toBe("bytes");
    expect(Buffer.from(await r.arrayBuffer()).equals(MP3)).toBe(true);
    const parte = await escuchar(mp3.id, { rango: "bytes=0-9" });
    expect(parte.status).toBe(206);
    expect(parte.headers.get("content-range")).toBe(`bytes 0-9/${MP3.length}`);
    expect(Buffer.from(await parte.arrayBuffer()).equals(MP3.subarray(0, 10))).toBe(true);
    expect((await escuchar(mp3.id, { rango: `bytes=${MP3.length + 5}-` })).status).toBe(416);
    const m4a = await (await subir(M4A, "b.m4a")).json();
    expect((await escuchar(m4a.id)).headers.get("content-type")).toBe("audio/mp4");
    const wav = await (await subir(WAV, "c.wav")).json();
    expect((await escuchar(wav.id)).headers.get("content-type")).toBe("audio/wav");
  });

  it("404 si está borrada, es de otra marca o falta el archivo; 401 sin sesión", async () => {
    const p = await (await subir(MP3)).json();
    expect((await escuchar(p.id, { sinSesion: true })).status).toBe(401);
    expect((await escuchar(pistaDeOtraMarca())).status).toBe(404);
    fs.rmSync(path.join(datos, "marca", "musica", `${p.id}.mp3`));
    const falta = await escuchar(p.id);
    expect(falta.status).toBe(404);
    expect((await falta.json()).error.codigo).toBe("archivo_falta");
    await borrar(p.id);
    const borrada = await escuchar(p.id);
    expect(borrada.status).toBe(404);
    expect((await borrada.json()).error.codigo).toBe("no_encontrado");
  });
});
