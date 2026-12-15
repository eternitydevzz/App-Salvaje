// POST /api/marca/branding/desde-logo: propone (no guarda) los colores sacados del logo de la marca; sin logo propio,
// los de Maestria.
import { describe, it, expect, beforeEach } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as desdeLogo from "@/app/api/marca/branding/desde-logo/route";
import * as logoRuta from "@/app/api/marca/logo/route";
import { BRANDING_MAESTRIA } from "@/lib/colores-logo";

let cookie: string;
beforeEach(async () => {
  prepararApp();
  cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
});

const pedir = async () => desdeLogo.POST(peticion("POST", "/api/marca/branding/desde-logo", { cookie, cuerpo: {} }));

describe("POST /api/marca/branding/desde-logo", () => {
  it("sin logo propio, los colores de Maestria", async () => {
    const r = await pedir();
    expect(r.status).toBe(200);
    expect((await r.json()).sugerido).toEqual(BRANDING_MAESTRIA);
  });

  it("con un logo propio, sus colores (y no guarda nada)", async () => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "logo-")), "l.png");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x12A150:s=80x80", "-frames:v", "1", f]);
    const form = new FormData();
    form.set("archivo", new File([new Uint8Array(fs.readFileSync(f))], "l.png"));
    const subida = await logoRuta.POST(new Request("http://127.0.0.1:3000/api/marca/logo", { method: "POST", headers: { cookie }, body: form }));
    expect(subida.status, await subida.clone().text()).toBe(201);
    const s = (await (await pedir()).json()).sugerido;
    expect(s.accent.slice(0, 2)).toBe("#1");
    expect(s.accent).not.toBe(BRANDING_MAESTRIA.accent);
  });

  it("sin sesión, 401", async () => {
    expect((await desdeLogo.POST(peticion("POST", "/api/marca/branding/desde-logo", { cuerpo: {} }))).status).toBe(401);
  });
});
