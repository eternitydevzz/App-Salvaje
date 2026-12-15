import { describe, it, expect, beforeEach } from "vitest";
import { formatoBytes, cuerpoClaveCli, estadoClaveCli, resultadoActualizar } from "@/lib/configuracion-ui";
import { prepararApp, peticion, cookieDe } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import * as actualizar from "@/app/api/sistema/actualizar/route";
import * as claves from "@/app/api/claves-cli/route";

describe("configuracion-ui · A7 Sistema", () => {
  it("enseña los bytes en la unidad que toca, con el separador del idioma", () => {
    expect(formatoBytes(0, "es")).toBe("0 B");
    expect(formatoBytes(1536, "en")).toBe("1.5 KB");
    expect(formatoBytes(1.5 * 1024 ** 3, "es")).toBe("1,5 GB");
    expect(formatoBytes(250 * 1024 ** 3, "en")).toBe("250 GB");
    expect(formatoBytes(3 * 1024 ** 4, "es")).toBe("3 TB");
  });
  it("el nombre de una clave nueva no puede quedar vacío y se recorta", () => {
    expect(cuerpoClaveCli("  Claude Code ")).toEqual({ ok: true, cuerpo: { nombre: "Claude Code" } });
    expect(cuerpoClaveCli("   ")).toEqual({ ok: false });
  });
  it("una clave anulada no se puede volver a revocar", () => {
    expect(estadoClaveCli({ anulada_en: null })).toBe("activa");
    expect(estadoClaveCli({ anulada_en: "2026-12-09T10:00:00Z" })).toBe("anulada");
  });
  it("«Actualizar» con 501 es una instrucción (doble clic en «Actualizar Maestria Clips.command»), no un éxito", () => {
    expect(resultadoActualizar(501, "no_disponible")).toBe("instruccion");
    expect(resultadoActualizar(401, "sin_sesion")).toBe("fallo");
    expect(resultadoActualizar(0, "error_red")).toBe("fallo");
    expect(resultadoActualizar(200)).toBe("hecho");
  });
});

describe("A7 contra la API real", () => {
  let cookie: string;
  beforeEach(async () => {
    prepararApp();
    cookie = cookieDe(await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } })));
  });

  it("POST /api/sistema/actualizar da 501 no_disponible, que la pantalla enseña como instrucción", async () => {
    const r = await actualizar.POST(peticion("POST", "/api/sistema/actualizar", { cookie }));
    const c = await r.json();
    expect(resultadoActualizar(r.status, c.error?.codigo)).toBe("instruccion");
    // spec.md:155: en la v1 se actualiza con doble clic en «Actualizar Maestria Clips.command» (y un .bundle si lo han enviado).
    expect(c.error.mensaje).toBe(
      "Actualizar desde la app todavía no está disponible. Cierra la app y, en la carpeta mac de Maestria Clips, haz doble clic en «Actualizar Maestria Clips.command» (si te han enviado un archivo .bundle, déjalo antes en esa carpeta): conserva tus datos y tus claves.",
    );
    expect(c.error.mensaje_en).toMatch(/Actualizar Maestria Clips\.command/);
    expect(c.error.mensaje_en).toMatch(/\.bundle/);
    expect(`${c.error.mensaje} ${c.error.mensaje_en}`).not.toMatch(/actualizar\.sh/);
  });

  it("la clave completa sale solo al crearla; la lista nunca la trae", async () => {
    const c = cuerpoClaveCli(" Claude Code ");
    if (!c.ok) throw new Error("debería valer");
    const r = await claves.POST(peticion("POST", "/api/claves-cli", { cookie, cuerpo: c.cuerpo }));
    expect(r.status).toBe(201);
    const creada = await r.json();
    expect(creada.clave).toMatch(/^mclips_/);
    const lista = await (await claves.GET(peticion("GET", "/api/claves-cli", { cookie }))).json();
    expect(lista.claves).toHaveLength(1);
    expect(JSON.stringify(lista)).not.toContain(creada.clave);
    expect(estadoClaveCli(lista.claves[0])).toBe("activa");
  });
});
