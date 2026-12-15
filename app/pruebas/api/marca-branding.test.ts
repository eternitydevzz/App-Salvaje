// Branding de la marca (diseño estilo-desde-enlace §5–6): colores y letra en datos/marca/branding.json, sin cambios de
// esquema. GET/PUT /api/marca/branding y cómo se pone encima del spec de un estilo.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as branding from "@/app/api/marca/branding/route";
import { aplicarBranding, leerBranding } from "@/lib/branding";
import type Database from "better-sqlite3";

let db: Database.Database;
let datos: string;
let cookie: string;
const marca = () => (db.prepare("SELECT id FROM marca LIMIT 1").get() as { id: string }).id;
const COLORES = { accent: "#FF0066", good: "#00AA55", bad: "#CC0000", ink: "#101010" };

beforeEach(async () => {
  ({ db, datos } = prepararApp());
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
});

const poner = (cuerpo: unknown) => branding.PUT(peticion("PUT", "/api/marca/branding", { cookie, cuerpo }));

describe("GET/PUT /api/marca/branding", () => {
  it("sin branding.json, GET da null", async () => {
    const r = await branding.GET(peticion("GET", "/api/marca/branding", { cookie }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ branding: null });
  });

  it("PUT guarda los cuatro colores y la letra en datos/marca/branding.json y GET los devuelve", async () => {
    const r = await poner({ branding: { ...COLORES, letra: "Poppins" } });
    expect(r.status, await r.clone().text()).toBe(200);
    const j = JSON.parse(fs.readFileSync(path.join(datos, "marca", "branding.json"), "utf8"));
    expect(j).toMatchObject({ marca_id: marca(), ...COLORES, letra: "Poppins" });
    const g = await (await branding.GET(peticion("GET", "/api/marca/branding", { cookie }))).json();
    expect(g.branding).toMatchObject({ ...COLORES, letra: "Poppins" });
  });

  it("PUT { branding: null } lo quita", async () => {
    await poner({ branding: COLORES });
    const r = await poner({ branding: null });
    expect(r.status).toBe(200);
    expect(fs.existsSync(path.join(datos, "marca", "branding.json"))).toBe(false);
    expect(leerBranding(marca())).toBeNull();
  });

  it("400 datos_invalidos con un color que no es #rrggbb, con el campo que falla", async () => {
    const r = await poner({ branding: { ...COLORES, good: "verde" } });
    expect(r.status).toBe(400);
    const e = (await r.json()).error;
    expect(e.codigo).toBe("datos_invalidos");
    expect(e.campo).toBe("good");
    expect(e.mensaje_en).toBeTruthy();
  });

  it("400 con campos de más o una letra demasiado larga", async () => {
    expect((await poner({ branding: { ...COLORES, logo: "x.png" } })).status).toBe(400);
    expect((await poner({ branding: { ...COLORES, letra: "x".repeat(61) } })).status).toBe(400);
    const r = await poner({ branding: { ...COLORES, letra: "Comic Sans" } }); // solo las letras que trae el editor
    expect(r.status).toBe(400);
    expect((await r.json()).error.campo).toBe("letra");
    expect((await poner({})).status).toBe(400);
  });

  it("sin sesión, 401", async () => {
    expect((await branding.GET(peticion("GET", "/api/marca/branding"))).status).toBe(401);
  });

  it("un branding.json de otra marca no cuenta", () => {
    fs.mkdirSync(path.join(datos, "marca"), { recursive: true });
    fs.writeFileSync(path.join(datos, "marca", "branding.json"), JSON.stringify({ marca_id: "OTRA", ...COLORES }));
    expect(leerBranding(marca())).toBeNull();
  });
});

describe("aplicarBranding", () => {
  const spec = { brand: { accent: "#1F7AF5", good: "#16A34A", bad: "#E5322D", ink: "#111111" }, captions: { max_words: 3 } };

  it("cambia spec.brand por los colores de la marca y no toca lo demás", () => {
    const r = aplicarBranding(spec, { ...COLORES, letra: "Poppins" });
    expect(r.brand).toEqual({ ...COLORES, font: "Poppins" }); // la letra de la marca manda en el render (estilo-replica)
    expect(r.captions).toEqual({ max_words: 3 });
    expect(spec.brand.accent).toBe("#1F7AF5"); // no cambia el original
  });

  it("sin letra, brand no lleva font", () => {
    expect(aplicarBranding(spec, { ...COLORES, letra: null }).brand).toEqual(COLORES);
  });

  it("sin branding, el spec queda igual", () => {
    expect(aplicarBranding(spec, null)).toEqual(spec);
  });
});
