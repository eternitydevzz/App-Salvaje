// Regla 39 del contrato (N7, FR-006): nombre y logo de la marca sin sesión, para la entrada y la bienvenida.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as marca from "@/app/api/marca/route";
import * as logo from "@/app/api/marca/logo/route";
import * as publica from "@/app/api/marca/publica/route";
import type Database from "better-sqlite3";

let db: Database.Database;
let datosDir: string;
beforeEach(() => {
  ({ db, datos: datosDir } = prepararApp());
});

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("resto-del-png")]);

async function crearCuenta(): Promise<string> {
  const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } }));
  return cookieDe(r);
}

async function subirLogo(cookie: string) {
  const form = new FormData();
  form.set("archivo", new File([new Uint8Array(PNG)], "logo.png"));
  const r = await logo.POST(new Request("http://127.0.0.1:3000/api/marca/logo", { method: "POST", headers: { cookie }, body: form }));
  expect(r.status).toBe(201);
  return r.json();
}

function tiposActividad(): string[] {
  return (db.prepare("SELECT tipo FROM actividad ORDER BY creado_en").all() as { tipo: string }[]).map((a) => a.tipo);
}

describe("GET /api/marca/publica (sin sesión)", () => {
  it("sin cuenta: 200 con nombre null y tiene_logo false", async () => {
    const r = await publica.GET(peticion("GET", "/api/marca/publica"));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ nombre: null, tiene_logo: false });
  });

  it("con cuenta y sin logo: el nombre y tiene_logo false; nada más de la marca", async () => {
    const cookie = await crearCuenta();
    await marca.PUT(peticion("PUT", "/api/marca", { cookie, cuerpo: { nombre: "Estudio Ana", tono: "cercano", oferta: "secreta" } }));
    const r = await publica.GET(peticion("GET", "/api/marca/publica"));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ nombre: "Estudio Ana", tiene_logo: false });
  });

  it("con cuenta y con logo: tiene_logo true; si el archivo desaparece, false", async () => {
    const cookie = await crearCuenta();
    const m = await subirLogo(cookie);
    expect(await (await publica.GET(peticion("GET", "/api/marca/publica"))).json()).toEqual({ nombre: "Maestria", tiene_logo: true });
    fs.rmSync(path.join(datosDir, m.logo_ruta));
    expect(await (await publica.GET(peticion("GET", "/api/marca/publica"))).json()).toEqual({ nombre: "Maestria", tiene_logo: false });
  });

  it("no registra actividad", async () => {
    await crearCuenta();
    const antes = tiposActividad().length;
    await publica.GET(peticion("GET", "/api/marca/publica"));
    expect(tiposActividad().length).toBe(antes);
  });
});

describe("GET /api/marca/logo sin sesión (regla 39)", () => {
  it("sin cuenta: 404 sin_logo", async () => {
    const r = await logo.GET(peticion("GET", "/api/marca/logo"));
    expect(r.status).toBe(404);
    expect((await r.json()).error.codigo).toBe("sin_logo");
  });

  it("con cuenta y sin logo: 404 sin_logo", async () => {
    await crearCuenta();
    const r = await logo.GET(peticion("GET", "/api/marca/logo"));
    expect(r.status).toBe(404);
    expect((await r.json()).error.codigo).toBe("sin_logo");
  });

  it("con cuenta y con logo: 200 con la imagen y sin registrar actividad", async () => {
    const cookie = await crearCuenta();
    await subirLogo(cookie);
    const antes = tiposActividad().length;
    const r = await logo.GET(peticion("GET", "/api/marca/logo"));
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await r.arrayBuffer()).equals(PNG)).toBe(true);
    expect(tiposActividad().length).toBe(antes);
  });

  it("POST y DELETE siguen pidiendo sesión, y GET /api/marca sigue dando 401", async () => {
    await crearCuenta();
    const form = new FormData();
    form.set("archivo", new File([new Uint8Array(PNG)], "logo.png"));
    expect((await logo.POST(new Request("http://127.0.0.1:3000/api/marca/logo", { method: "POST", body: form }))).status).toBe(401);
    expect((await logo.DELETE(peticion("DELETE", "/api/marca/logo"))).status).toBe(401);
    const r = await marca.GET(peticion("GET", "/api/marca"));
    expect(r.status).toBe(401);
    expect((await r.json()).error.codigo).toBe("sin_sesion");
  });
});
