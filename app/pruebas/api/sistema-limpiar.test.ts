// B7 · regla 21: «Limpiar lo publicado» (FR-039). Vista previa con token; solo borra el mp4 de versiones ya publicadas.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as vistaPrevia from "@/app/api/sistema/limpiar/vista-previa/route";
import * as limpiar from "@/app/api/sistema/limpiar/route";
import * as metricas from "@/app/api/metricas/route";
import { nuevoId } from "@/lib/ulid";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
let cuenta: string;
const T = "2026-12-01T00:00:00Z";

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  cuenta = nuevoId();
  db.prepare("INSERT INTO cuenta_social (id, marca_id, persona_id, red, usuario, zernio_cuenta_id, creado_en, actualizado_en) VALUES (?, ?, ?, 'instagram', 'x', 'Z1', ?, ?)").run(cuenta, ids.marca_id, ids.persona_id, T, T);
});

/** Versión con su archivo (si `bytes`) y publicaciones en los estados dados. Devuelve { version, archivo, publicaciones }. */
function version(o: { estados: string[]; bytes?: number; ruta?: string }) {
  const bruto = nuevoId(), clip = nuevoId(), v = nuevoId();
  const ruta = o.ruta ?? `versiones/${v}.mp4`;
  const archivo = path.resolve(datos, ruta);
  if (o.bytes !== undefined) {
    fs.mkdirSync(path.dirname(archivo), { recursive: true });
    fs.writeFileSync(archivo, Buffer.alloc(o.bytes));
  }
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?)").run(bruto, ids.marca_id, ids.persona_id, T, T);
  db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 0, 10, ?, ?)").run(clip, ids.marca_id, ids.persona_id, bruto, T, T);
  db.prepare("INSERT INTO version (id, marca_id, persona_id, clip_id, formato, huella_dhash, ruta, limpio, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 'vertical_completo', '[\"0123456789abcdef\",\"1234567890abcdef\"]', ?, 1, ?, ?)").run(v, ids.marca_id, ids.persona_id, clip, ruta, T, T);
  const publicaciones = o.estados.map((estado) => {
    const p = nuevoId();
    db.prepare("INSERT INTO publicacion (id, marca_id, persona_id, version_id, cuenta_social_id, tipo, estado, publicada_en, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'trial', ?, ?, ?, ?)").run(
      p, ids.marca_id, ids.persona_id, v, cuenta, estado, estado === "publicada" ? T : null, T, T,
    );
    return p;
  });
  return { version: v, archivo, publicaciones };
}

const pedirVista = (c: string | null = cookie) => vistaPrevia.POST(peticion("POST", "/api/sistema/limpiar/vista-previa", { cookie: c ?? undefined, cuerpo: {} }));
const confirmar = (cuerpo: unknown, c: string | null = cookie) => limpiar.POST(peticion("POST", "/api/sistema/limpiar", { cookie: c ?? undefined, cuerpo }));
const eliminado = (v: string) => (db.prepare("SELECT eliminado_en FROM version WHERE id = ?").get(v) as { eliminado_en: string | null }).eliminado_en;

describe("regla 21 · limpiar lo publicado", () => {
  it("la vista previa solo incluye versiones publicadas, sin pendientes y con el archivo dentro de datos; no borra nada", async () => {
    const si = version({ estados: ["publicada"], bytes: 3000 });
    const siConFallida = version({ estados: ["fallida", "publicada"], bytes: 1000 });
    const pendiente = version({ estados: ["publicada", "pendiente"], bytes: 500 });
    const sinPublicar = version({ estados: [], bytes: 500 });
    const soloFallida = version({ estados: ["fallida"], bytes: 500 });
    const fuera = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-fuera-"));
    fs.writeFileSync(path.join(fuera, "f.mp4"), Buffer.alloc(10));
    const fueraDeDatos = version({ estados: ["publicada"], ruta: path.relative(datos, path.join(fuera, "f.mp4")) });

    const r = await pedirVista();
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.archivos.map((a: { version_id: string }) => a.version_id).sort()).toEqual([si.version, siConFallida.version].sort());
    expect(j.archivos.find((a: { version_id: string }) => a.version_id === si.version)).toEqual({ version_id: si.version, ruta: `versiones/${si.version}.mp4`, bytes: 3000 });
    expect(j.total_bytes).toBe(4000);
    expect(j.token_confirmacion).toMatch(/^conf_/);
    expect(j.que_pasara).toMatch(/2 vídeos/);
    expect(j.que_pasara).toMatch(/no se podrán volver a publicar/);
    for (const v of [si, siConFallida, pendiente, sinPublicar, soloFallida]) expect(fs.existsSync(v.archivo)).toBe(true);
    expect(fs.existsSync(path.join(fuera, "f.mp4"))).toBe(true);
    expect(eliminado(si.version)).toBeNull();
    expect(fueraDeDatos.version).toBeTruthy();
  });

  it("sin confirmar:true no borra; con el token borra el archivo, marca la versión y el token no vale dos veces", async () => {
    const v = version({ estados: ["publicada"], bytes: 2048 });
    const otra = version({ estados: [], bytes: 100 });
    const { token_confirmacion } = await (await pedirVista()).json();

    const sin = await confirmar({ token_confirmacion });
    expect(sin.status).toBe(400);
    expect((await sin.json()).error.codigo).toBe("datos_invalidos");
    expect(fs.existsSync(v.archivo)).toBe(true);

    const r = await confirmar({ confirmar: true, token_confirmacion });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ borrados: 1, liberados_bytes: 2048 });
    expect(fs.existsSync(v.archivo)).toBe(false);
    expect(eliminado(v.version)).not.toBeNull();
    expect(fs.existsSync(otra.archivo)).toBe(true);
    expect(eliminado(otra.version)).toBeNull();

    const otraVez = await confirmar({ confirmar: true, token_confirmacion });
    expect(otraVez.status).toBe(400);
    expect((await otraVez.json()).error.codigo).toBe("token_invalido");
  });

  it("un token de otra acción no vale", async () => {
    version({ estados: ["publicada"], bytes: 10 });
    const r = await confirmar({ confirmar: true, token_confirmacion: "conf_inventado" });
    expect(r.status).toBe(400);
    expect((await r.json()).error.codigo).toBe("token_invalido");
  });

  it("si un archivo ya no está, cuenta como borrado y deja un aviso en Logs", async () => {
    const v = version({ estados: ["publicada"], bytes: 10 });
    const { token_confirmacion } = await (await pedirVista()).json();
    fs.rmSync(v.archivo);
    const r = await confirmar({ confirmar: true, token_confirmacion });
    expect(await r.json()).toEqual({ borrados: 1, liberados_bytes: 0 });
    expect(eliminado(v.version)).not.toBeNull();
    const e = db.prepare("SELECT sitio, texto FROM error_app").all() as { sitio: string; texto: string }[];
    expect(e).toEqual([{ sitio: "sistema.limpiar", texto: expect.stringContaining(v.version) }]);
  });

  it("las métricas de la publicación siguen saliendo después de limpiar", async () => {
    const v = version({ estados: ["publicada"], bytes: 10 });
    db.prepare("INSERT INTO metrica (id, marca_id, persona_id, publicacion_id, leida_en, vistas, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 1234, ?, ?)").run(nuevoId(), ids.marca_id, ids.persona_id, v.publicaciones[0], T, T, T);
    const { token_confirmacion } = await (await pedirVista()).json();
    await confirmar({ confirmar: true, token_confirmacion });
    const m = await (await metricas.GET(peticion("GET", `/api/metricas?publicacion=${v.publicaciones[0]}`, { cookie }))).json();
    expect(JSON.stringify(m)).toMatch(/1234/);
  });

  it("401 sin sesión y queda en actividad", async () => {
    expect((await pedirVista(null)).status).toBe(401);
    expect((await confirmar({ confirmar: true, token_confirmacion: "x" }, null)).status).toBe(401);
    version({ estados: ["publicada"], bytes: 10 });
    const { token_confirmacion } = await (await pedirVista()).json();
    await confirmar({ confirmar: true, token_confirmacion });
    const tipos = (db.prepare("SELECT tipo, resultado FROM actividad ORDER BY creado_en").all() as { tipo: string; resultado: string }[]).map((a) => a.tipo);
    expect(tipos).toEqual(expect.arrayContaining(["sistema.limpiar_vista_previa", "sistema.limpiar"]));
  });

  it("P17: al confirmar no toca lo sin publicar, lo fallido ni una versión con una publicación programada pendiente", async () => {
    const publicada = version({ estados: ["publicada"], bytes: 1000 });
    const sinPublicar = version({ estados: [], bytes: 200 });
    const soloFallida = version({ estados: ["fallida"], bytes: 200 });
    const programada = version({ estados: ["publicada", "pendiente"], bytes: 300 });
    // Una programada se guarda «pendiente» con la hora futura en publicada_en (lib/publicaciones.ts).
    db.prepare("UPDATE publicacion SET publicada_en = '2099-01-01T10:00:00Z', zernio_post_id = 'zp_prog' WHERE id = ?").run(programada.publicaciones[1]);

    const { token_confirmacion } = await (await pedirVista()).json();
    const r = await confirmar({ confirmar: true, token_confirmacion });
    expect(await r.json()).toEqual({ borrados: 1, liberados_bytes: 1000 });
    expect(fs.existsSync(publicada.archivo)).toBe(false);
    for (const v of [sinPublicar, soloFallida, programada]) {
      expect(fs.existsSync(v.archivo), v.version).toBe(true);
      expect(eliminado(v.version), v.version).toBeNull();
    }
    const prog = db.prepare("SELECT estado, publicada_en, eliminado_en FROM publicacion WHERE id = ?").get(programada.publicaciones[1]);
    expect(prog).toEqual({ estado: "pendiente", publicada_en: "2099-01-01T10:00:00Z", eliminado_en: null });
  });

  it("P17: si entre la vista previa y la confirmación se programa una publicación de esa versión, ya no se borra", async () => {
    const v = version({ estados: ["publicada"], bytes: 1000 });
    const { archivos, token_confirmacion } = await (await pedirVista()).json();
    expect(archivos.map((a: { version_id: string }) => a.version_id)).toEqual([v.version]);
    db.prepare("INSERT INTO publicacion (id, marca_id, persona_id, version_id, cuenta_social_id, tipo, estado, zernio_post_id, publicada_en, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, 'trial', 'pendiente', 'zp_prog', '2099-01-01T10:00:00Z', ?, ?)").run(
      nuevoId(), ids.marca_id, ids.persona_id, v.version, cuenta, T, T,
    );
    expect(await (await confirmar({ confirmar: true, token_confirmacion })).json()).toEqual({ borrados: 0, liberados_bytes: 0 });
    expect(fs.existsSync(v.archivo)).toBe(true);
    expect(eliminado(v.version)).toBeNull();
  });
});
