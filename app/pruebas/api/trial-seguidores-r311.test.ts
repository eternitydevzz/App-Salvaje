// Mejora 1 del informe de R3-11 (docs/INFORME-R3-11.md §4): Instagram rechaza el Trial Reel de una cuenta con menos de
// 200 seguidores (ensayo del 12-dic). La vista previa lo mira antes en Zernio (GET /v1/accounts, followersCount) y, si se
// sabe que no llega, da 422 trial_sin_seguidores y no emite token. Si Zernio no da el dato, todo sigue como antes.
// Sin simulación para Zernio solo mientras dura cada llamada y con el fetch global falso: nunca sale a internet.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as cuentas from "@/app/api/cuentas/route";
import * as previa from "@/app/api/publicaciones/vista-previa/route";
import { nuevoId } from "@/lib/ulid";
import { olvidarTokens } from "@/lib/confirmacion";
import { reiniciarLimites } from "@/lib/limite";
import { guardarClave } from "@/lib/conexiones";
import { fetchFalso } from "@/integraciones/comun/fetch-falso";
import type Database from "better-sqlite3";

const ZID = "ZID_SEGUIDORES_1";
const grabada = (status: number, cuerpo: unknown) => ({ _origen: "prueba", status, cuerpo });
let db: Database.Database;
let datos: string;
let cookie: string;
let cuenta: string;
let version: string;

function crearVersion(ids: { marca_id: string; persona_id: string }): string {
  const ahora = new Date().toISOString();
  const bruto = nuevoId(), clip = nuevoId(), v = nuevoId();
  db.prepare("INSERT INTO bruto (id, marca_id, persona_id, origen, creado_en, actualizado_en) VALUES (?, ?, ?, 'archivo', ?, ?)").run(bruto, ids.marca_id, ids.persona_id, ahora, ahora);
  db.prepare("INSERT INTO clip (id, marca_id, persona_id, bruto_id, inicio_s, fin_s, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 0, 30, ?, ?)").run(clip, ids.marca_id, ids.persona_id, bruto, ahora, ahora);
  const ruta = `versiones/${v}.mp4`;
  fs.mkdirSync(path.join(datos, "versiones"), { recursive: true });
  fs.writeFileSync(path.join(datos, ruta), "video de prueba");
  db.prepare(
    "INSERT INTO version (id, marca_id, persona_id, clip_id, formato, descripcion, huella_dhash, ruta, limpio, creado_en, actualizado_en) VALUES (?, ?, ?, ?, 'vertical_completo', 'Gancho', ?, ?, 1, ?, ?)",
  ).run(v, ids.marca_id, ids.persona_id, clip, `h-${v}`, ruta, ahora, ahora);
  return v;
}

/** Zernio falso: GET /v1/accounts con `cuentas`; lo demás, 404. */
const zernio = (cuentas: { status: number; cuerpo: unknown }) =>
  fetchFalso((metodo, url) => (metodo === "GET" && url.pathname.endsWith("/v1/accounts") ? grabada(cuentas.status, cuentas.cuerpo) : grabada(404, { error: "no previsto" })));
const conSeguidores = (n: number) => grabada(200, { hasAnalyticsAccess: true, accounts: [{ _id: ZID, platform: "instagram", followersCount: n, followersLastUpdated: "2026-12-14T06:00:00Z" }] });

async function vistaPrevia(f: ReturnType<typeof fetchFalso>, tipo: "trial" | "normal"): Promise<Response> {
  const antes = process.env.MCLIPS_SIMULAR;
  process.env.MCLIPS_SIMULAR = "0";
  vi.stubGlobal("fetch", f.fetch);
  try {
    return await previa.POST(peticion("POST", "/api/publicaciones/vista-previa", { cookie, cuerpo: { version_id: version, cuenta_social_id: cuenta, tipo } }));
  } finally {
    process.env.MCLIPS_SIMULAR = antes;
    vi.unstubAllGlobals();
  }
}
const pedidosCuentas = (f: ReturnType<typeof fetchFalso>) => f.llamadas.filter((l) => l.url.pathname.endsWith("/v1/accounts")).length;

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  olvidarTokens();
  reiniciarLimites();
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  const ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
  cuenta = (await (await cuentas.POST(peticion("POST", "/api/cuentas", { cookie, cuerpo: { red: "instagram", usuario: "pocos_seguidores", zernio_cuenta_id: ZID } }))).json()).cuenta.id;
  version = crearVersion(ids);
  guardarClave(db, ids, "zernio", "zk_clave_de_prueba_seguidores_1234");
});
afterEach(() => vi.unstubAllGlobals());

describe("vista previa de un Trial Reel: seguidores (mejora 1 de R3-11)", () => {
  it("con menos de 200 seguidores → 422 trial_sin_seguidores, sin token, con el número y en los dos idiomas", async () => {
    const f = zernio(conSeguidores(87));
    const r = await vistaPrevia(f, "trial");
    expect(r.status).toBe(422);
    const { error, token_confirmacion } = await r.json();
    expect(token_confirmacion).toBeUndefined();
    expect(error.codigo).toBe("trial_sin_seguidores");
    expect(error.mensaje).toMatch(/87 seguidores/);
    expect(error.mensaje).toMatch(/Reel normal/);
    expect(error.mensaje_en).toMatch(/Regular Reel/);
  });

  it("con 200 o más, sigue como siempre (token)", async () => {
    const r = await vistaPrevia(zernio(conSeguidores(200)), "trial");
    expect(r.status).toBe(200);
    expect((await r.json()).token_confirmacion).toMatch(/^conf_/);
  });

  it("un Reel normal no pregunta los seguidores", async () => {
    const f = zernio(conSeguidores(5));
    expect((await vistaPrevia(f, "normal")).status).toBe(200);
    expect(pedidosCuentas(f)).toBe(0);
  });

  it("si Zernio no da el dato (sin acceso a analíticas) o falla, no bloquea", async () => {
    expect((await vistaPrevia(zernio(grabada(200, { hasAnalyticsAccess: false, accounts: [{ _id: ZID, platform: "instagram" }] })), "trial")).status).toBe(200);
    const caido = zernio(grabada(500, { error: "caído" }));
    expect((await vistaPrevia(caido, "trial")).status).toBe(200);
    expect(pedidosCuentas(caido)).toBeGreaterThan(0);
  });
});
