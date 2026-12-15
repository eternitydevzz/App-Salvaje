// Regla 45 (FR-009, 11-dic): el error de un trabajo fallido sale en inglés con la interfaz en inglés. Los motores lo
// escriben en español; la interfaz lo traduce por su código. La prueba saca los códigos del propio código de los motores.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { errorDeResultado } from "@/lib/pantallas-b";
import { TEXTOS } from "@/i18n/textos";

const MOTORES = path.resolve(__dirname, "../../../motores");

function archivosPy(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const r = path.join(dir, e.name);
    // `pruebas` no son motores y `reelkit/kit` es el editor de reels de fuera (sus textos no son errores de motor).
    if (e.isDirectory()) return ["pruebas", "kit", "__pycache__"].includes(e.name) || e.name.startsWith(".") ? [] : archivosPy(r);
    return e.name.endsWith(".py") ? [r] : [];
  });
}

/** Códigos de error de los motores: un literal `"codigo_x"` seguido de su mensaje (`"Mayúscula…"`), o `"codigo": "x"`. */
function codigosDeMotores(): string[] {
  const c = new Set<string>();
  for (const f of archivosPy(MOTORES)) {
    const s = fs.readFileSync(f, "utf8");
    for (const m of s.matchAll(/"([a-z]+(?:_[a-z]+)+)",\s*f?"[A-ZÁÉÍÓÚÑ¿]/g)) c.add(m[1]);
    for (const m of s.matchAll(/"codigo":\s*"([a-z_]+)"/g)) c.add(m[1]);
  }
  return [...c].sort();
}

/** FR-043: el trabajo `paginas` corre en la app; sus errores son los `ErrorApiLocal("codigo", …)` de paginas.ts e ia.ts. */
function codigosDelTrabajoPaginas(): string[] {
  const c = new Set<string>();
  for (const f of ["../../src/lib/paginas.ts", "../../src/lib/ia.ts"]) {
    const s = fs.readFileSync(path.resolve(__dirname, f), "utf8");
    for (const m of s.matchAll(/ErrorApiLocal\(\s*"([a-z_]+)"/g)) c.add(m[1]);
  }
  return [...c].sort();
}

const ESPANOL = /[áéíóúñ¿¡«»]|\b(el|la|los|las|del|que|vídeo|no se)\b/i;
const MENSAJE = "Mensaje original en español.";

describe("regla 45 · error de un trabajo en el idioma de la interfaz", () => {
  const codigos = [...codigosDeMotores(), "fallo_motor", ...codigosDelTrabajoPaginas()]; // fallo_motor lo pone la app (lib/motores.ts)

  it("FR-043: encuentra los códigos del trabajo de las páginas oficiales", () => {
    for (const c of ["sin_transcripcion", "sin_navegador", "claude_no_conectado", "respuesta_invalida", "no_encontrado"]) expect(codigos).toContain(c);
  });

  it("encuentra los códigos de los motores", () => {
    for (const c of ["video_ilegible", "entrada_invalida", "sin_espacio", "descarga_fallida", "render_fallido", "cierre_inesperado"]) expect(codigos).toContain(c);
    expect(codigos.length).toBeGreaterThanOrEqual(30);
  });

  it("en inglés, cada código sale en inglés", () => {
    for (const codigo of codigos) {
      const en = errorDeResultado({ error: MENSAJE, codigo }, "en");
      expect(en, codigo).not.toBe(MENSAJE);
      expect(en, codigo).toBeTruthy();
      expect(en, codigo).not.toMatch(ESPANOL);
    }
  });

  it("en español, el mensaje original; sin código o con uno desconocido, también el original", () => {
    expect(errorDeResultado({ error: MENSAJE, codigo: "video_ilegible" }, "es")).toBe(MENSAJE);
    expect(errorDeResultado({ error: MENSAJE, codigo: "video_ilegible" })).toBe(MENSAJE);
    expect(errorDeResultado({ error: MENSAJE }, "en")).toBe(MENSAJE);
    expect(errorDeResultado({ error: MENSAJE, codigo: "otro_codigo" }, "en")).toBe(MENSAJE);
    expect(errorDeResultado(null, "en")).toBeNull();
  });
});

/**
 * P14: códigos de un trabajo que pone la propia app (no los motores Python): los `ErrorMotorApp("…"` de lib/motores.ts y
 * lib/pipeline.ts, y los `ErrorApiLocal("…"` de guardarBruto (lib/brutos.ts), que el gancho «descargar» lanza dentro del trabajo.
 */
function codigosDeTrabajosDeLaApp(): string[] {
  const c = new Set<string>();
  for (const f of ["../../src/lib/motores.ts", "../../src/lib/pipeline.ts"]) {
    for (const m of fs.readFileSync(path.resolve(__dirname, f), "utf8").matchAll(/ErrorMotorApp\(\s*"([a-z_]+)"/g)) c.add(m[1]);
  }
  const brutos = fs.readFileSync(path.resolve(__dirname, "../../src/lib/brutos.ts"), "utf8");
  const guardar = brutos.slice(brutos.indexOf("export async function guardarBruto"), brutos.indexOf("export async function subirBrutos"));
  for (const m of guardar.matchAll(/ErrorApiLocal\(\s*"([a-z_]+)"/g)) c.add(m[1]);
  return [...c].sort();
}

// P14 arreglado (A5): los de lib/motores.ts ya tienen trab_err.* en textos.ts. Si sale uno nuevo sin texto, va aquí.
const SIN_TRAB_ERR_CONOCIDOS: string[] = [];

describe("P14 · regla 45: también los códigos de trabajo que pone la app", () => {
  const todos = codigosDeTrabajosDeLaApp();
  const codigos = todos.filter((c) => !SIN_TRAB_ERR_CONOCIDOS.includes(c));

  it("encuentra archivo_grande, resultado_invalido y los del ejecutor de motores", () => {
    for (const c of ["archivo_grande", "resultado_invalido", "sin_espacio", "video_ilegible", "cierre_inesperado", "python_falta", "motor_colgado"]) expect(todos, c).toContain(c);
  });

  it("cada uno tiene trab_err.<codigo> en español y en inglés, y la interfaz en inglés lo enseña", () => {
    const es = TEXTOS.es as Record<string, string>, en = TEXTOS.en as Record<string, string>;
    for (const codigo of codigos) {
      expect(es[`trab_err.${codigo}`], `es trab_err.${codigo}`).toBeTruthy();
      expect(en[`trab_err.${codigo}`], `en trab_err.${codigo}`).toBeTruthy();
      expect(en[`trab_err.${codigo}`], codigo).not.toMatch(ESPANOL);
      expect(errorDeResultado({ error: MENSAJE, codigo }, "en"), codigo).toBe(en[`trab_err.${codigo}`]);
    }
  });

  it("todos, también los de SIN_TRAB_ERR_CONOCIDOS, tienen trab_err en inglés", () => {
    for (const codigo of todos) expect((TEXTOS.en as Record<string, string>)[`trab_err.${codigo}`], codigo).toBeTruthy();
  });

  it("todo trab_err.* existe en los dos idiomas", () => {
    const es = Object.keys(TEXTOS.es).filter((k) => k.startsWith("trab_err.")).sort();
    const en = Object.keys(TEXTOS.en).filter((k) => k.startsWith("trab_err.")).sort();
    expect(en).toEqual(es);
    expect(es.length).toBeGreaterThan(0);
  });
});
