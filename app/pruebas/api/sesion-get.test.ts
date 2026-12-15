import { describe, it, expect, beforeEach } from "vitest";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";

beforeEach(() => {
  prepararApp();
});

describe("GET /api/sesion", () => {
  it("dice si hay cuenta y si la sesión está abierta, sin datos secretos", async () => {
    let r = await sesion.GET(peticion("GET", "/api/sesion"));
    expect(await r.json()).toEqual({ hay_cuenta: false, sesion_abierta: false, persona: null });
    const entrar = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } }));
    r = await sesion.GET(peticion("GET", "/api/sesion"));
    expect(await r.json()).toEqual({ hay_cuenta: true, sesion_abierta: false, persona: null });
    r = await sesion.GET(peticion("GET", "/api/sesion", { cookie: cookieDe(entrar) }));
    const c = await r.json();
    expect(c.sesion_abierta).toBe(true);
    expect(c.persona.email).toBe("ana@ejemplo.com");
    expect(c.persona).not.toHaveProperty("hash_contrasena");
  });
});
