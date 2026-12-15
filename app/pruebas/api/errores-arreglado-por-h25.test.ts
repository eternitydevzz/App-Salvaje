// H25: «por» de POST /api/errores/:id/arreglado se guarda en arreglado_por (antes se ignoraba).
// Valores: los que admite la columna (persona, claude_mcp, claude_cli, sistema) y «claude», que es
// el canal de Claude que llama. Otro valor da 400 datos_invalidos. Con clave de CLI/MCP, «persona» también da 400:
// Claude no puede decir que lo arregló la persona.
import { describe, it, expect, beforeEach } from "vitest";
import { prepararApp, peticion, cookieDe, params } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as claves from "@/app/api/claves-cli/route";
import * as arreglado from "@/app/api/errores/[id]/arreglado/route";
import { registrarError } from "@/lib/registro";
import { reiniciarLimites } from "@/lib/limite";
import type Database from "better-sqlite3";

let db: Database.Database;
let cookie: string;
let ids: { marca_id: string; persona_id: string };
let clave: string;
beforeEach(async () => {
  ({ db } = prepararApp());
  reiniciarLimites();
  const r = await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } }));
  cookie = cookieDe(r);
  const { persona } = await r.json();
  ids = { persona_id: persona.id, marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id };
  clave = (await (await claves.POST(peticion("POST", "/api/claves-cli", { cookie, cuerpo: { nombre: "Claude Code" } }))).json()).clave;
});

function conClave(id: string, quien: string, cuerpo?: unknown): Request {
  const cabeceras: Record<string, string> = { authorization: `Bearer ${clave}`, "x-mclips-quien": quien };
  if (cuerpo !== undefined) cabeceras["content-type"] = "application/json";
  return new Request(`http://127.0.0.1:4317/api/errores/${id}/arreglado`, {
    method: "POST",
    headers: cabeceras,
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
}

let n = 0;
const nuevo = () => registrarError(db, { ...ids, sitio: "x", texto: `y${n++}` });
const guardado = (id: string) =>
  db.prepare("SELECT arreglado_por, arreglado_en FROM error_app WHERE id = ?").get(id) as { arreglado_por: string | null; arreglado_en: string | null };

describe("H25 · POST /api/errores/:id/arreglado con «por»", () => {
  it("con clave de CLI o MCP, «por: persona» da 400 datos_invalidos con campo «por» y no marca nada", async () => {
    for (const quien of ["claude_cli", "claude_mcp"]) {
      const e = nuevo();
      const r = await arreglado.POST(conClave(e.id, quien, { por: "persona" }), params({ id: e.id }));
      expect(r.status).toBe(400);
      const { error } = await r.json();
      expect(error.codigo).toBe("datos_invalidos");
      expect(error.campo).toBe("por");
      expect(error.mensaje).toContain("persona");
      expect(error.mensaje_en).toContain("persona");
      expect(guardado(e.id).arreglado_en).toBeNull();
    }
  });

  it("la persona (sesión) sí puede poner «por: persona» y los demás valores de la columna", async () => {
    for (const por of ["persona", "claude_mcp", "claude_cli", "sistema"]) {
      const e = nuevo();
      const r = await arreglado.POST(peticion("POST", `/api/errores/${e.id}/arreglado`, { cookie, cuerpo: { por } }), params({ id: e.id }));
      expect(r.status).toBe(200);
      expect(guardado(e.id).arreglado_por).toBe(por);
    }
  });

  it("«por: claude» guarda el canal de Claude que llama (claude_cli o claude_mcp)", async () => {
    const a = nuevo();
    expect((await arreglado.POST(conClave(a.id, "claude_cli", { por: "claude" }), params({ id: a.id }))).status).toBe(200);
    expect(guardado(a.id).arreglado_por).toBe("claude_cli");
    const b = nuevo();
    expect((await arreglado.POST(conClave(b.id, "claude_mcp", { por: "claude" }), params({ id: b.id }))).status).toBe(200);
    expect(guardado(b.id).arreglado_por).toBe("claude_mcp");
  });

  it("con clave acepta los valores exactos de la columna salvo persona", async () => {
    for (const por of ["claude_mcp", "claude_cli", "sistema"]) {
      const e = nuevo();
      const r = await arreglado.POST(conClave(e.id, "claude_mcp", { por }), params({ id: e.id }));
      expect(r.status).toBe(200);
      expect(guardado(e.id).arreglado_por).toBe(por);
    }
  });

  it("sin «por» sigue guardando quien llama", async () => {
    const e = nuevo();
    await arreglado.POST(conClave(e.id, "claude_mcp"), params({ id: e.id }));
    expect(guardado(e.id).arreglado_por).toBe("claude_mcp");
    const f = nuevo();
    await arreglado.POST(peticion("POST", `/api/errores/${f.id}/arreglado`, { cookie }), params({ id: f.id }));
    expect(guardado(f.id).arreglado_por).toBe("persona");
  });

  it("un valor que la app no admite da 400 datos_invalidos con campo «por» y no marca nada", async () => {
    for (const por of ["codex", "", 3, "Persona", null]) {
      const e = nuevo();
      const r = await arreglado.POST(conClave(e.id, "claude_cli", { por }), params({ id: e.id }));
      expect(r.status).toBe(400);
      const { error } = await r.json();
      expect(error.codigo).toBe("datos_invalidos");
      expect(error.campo).toBe("por");
      expect(error.mensaje).toContain("persona");
      expect(error.mensaje_en).toContain("persona");
      expect(guardado(e.id).arreglado_en).toBeNull();
    }
  });

  it("«por: claude» desde la sesión de la persona da 400: hay que decir qué canal", async () => {
    const e = nuevo();
    const r = await arreglado.POST(peticion("POST", `/api/errores/${e.id}/arreglado`, { cookie, cuerpo: { por: "claude" } }), params({ id: e.id }));
    expect(r.status).toBe(400);
    const { error } = await r.json();
    expect(error.campo).toBe("por");
    expect(error.mensaje).toContain("claude_cli");
    expect(guardado(e.id).arreglado_en).toBeNull();
  });
});
