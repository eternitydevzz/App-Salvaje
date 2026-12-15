// P6 · Errores de la API traducidos por código cuando la interfaz está en inglés (regla 32, FR-009).
import { afterEach, describe, expect, it, vi } from "vitest";
import { CODIGOS_TRADUCIDOS, traducirError } from "@/lib/errores-ui";
import { llamar } from "@/lib/llamar";

describe("P13 · regla 41: ya_existe en inglés conserva la cuenta del mensaje", () => {
  it("«@ana ya está añadida.» → «@ana is already on the list.»; sin cuenta legible, «This account…»", () => {
    expect(traducirError({ codigo: "ya_existe", mensaje: "@ana.ruiz ya está añadida." }, "en").mensaje).toBe("@ana.ruiz is already on the list.");
    expect(traducirError({ codigo: "ya_existe", mensaje: "@rival_ai ya está en tu competencia." }, "en").mensaje).toBe("@rival_ai is already on the list.");
    expect(traducirError({ codigo: "ya_existe", mensaje: "Repetida." }, "en").mensaje).toBe("This account is already on the list.");
    expect(traducirError({ codigo: "ya_existe", mensaje: "@ana ya está añadida." }, "es").mensaje).toBe("@ana ya está añadida.");
  });
});

const CODIGOS = [
  "datos_invalidos",
  "no_encontrado",
  "sin_transcripcion",
  "claude_no_conectado",
  "respuesta_invalida",
  "sin_conexion",
  "sin_respuesta",
  "token_invalido",
  "token_caducado",
  "nombre_repetido",
  "muestra_larga",
  "sin_versiones",
  "estilo_incompleto",
  "estilo_no_validado",
  "archivo_falta",
  "archivo_grande",
  "sin_espacio",
  "credenciales",
];

describe("traducirError", () => {
  it("conoce todos los códigos del paquete", () => {
    for (const c of CODIGOS) expect(CODIGOS_TRADUCIDOS, c).toContain(c);
  });

  it("en inglés cambia el mensaje de cada código conocido por un texto en inglés y conserva el código", () => {
    for (const c of CODIGOS) {
      const r = traducirError({ codigo: c, mensaje: "Mensaje del servidor en español." }, "en", "/api/x");
      expect(r.codigo).toBe(c);
      expect(r.mensaje, c).not.toBe("Mensaje del servidor en español.");
      expect(r.mensaje.trim(), c).not.toBe("");
      expect(r.mensaje, c).not.toMatch(/[áéíóúñ¿¡]/i);
    }
  });

  it("en español deja el mensaje del servidor", () => {
    const e = { codigo: "no_encontrado", mensaje: "No existe ese clip." };
    expect(traducirError(e, "es", "/api/clips/1")).toEqual(e);
  });

  it("con un código que no conoce deja el mensaje del servidor", () => {
    const e = { codigo: "codigo_raro", mensaje: "Algo concreto del servidor." };
    expect(traducirError(e, "en", "/api/x")).toEqual(e);
  });

  it("distingue las credenciales al entrar de las de recuperar el acceso (mismo código, distinta ruta)", () => {
    const entrar = traducirError({ codigo: "credenciales", mensaje: "El email o la contraseña no son correctos." }, "en", "/api/sesion");
    const recuperar = traducirError({ codigo: "credenciales", mensaje: "El email o la clave de recuperación no son correctos." }, "en", "/api/sesion/recuperar");
    expect(entrar.mensaje).toMatch(/password/i);
    expect(recuperar.mensaje).toMatch(/recovery key/i);
  });
});

describe("N9 · códigos de créditos y de conexiones (regla 34)", () => {
  it("sin_creditos, clave_invalida y codex_no_conectado se traducen al inglés", () => {
    const casos: Record<string, RegExp> = {
      sin_creditos: /credits/i,
      clave_invalida: /key/i,
      codex_no_conectado: /Codex/,
    };
    for (const [c, patron] of Object.entries(casos)) {
      expect(CODIGOS_TRADUCIDOS, c).toContain(c);
      const r = traducirError({ codigo: c, mensaje: "Mensaje del servidor en español." }, "en", "/api/x");
      expect(r.codigo).toBe(c);
      expect(r.mensaje, c).toMatch(patron);
      expect(r.mensaje, c).not.toMatch(/[áéíóúñ¿¡]/i);
    }
  });
});

describe("H9 · códigos de Publicar (regla 32): en inglés no salen en español", () => {
  const PUBLICAR = [
    "cuenta_inactiva",
    "cuenta_sin_zernio",
    "version_sin_limpiar",
    "no_reintentable",
    "en_envio",
    "sin_clave",
    "no_se_pudo_comprobar",
    "publicacion_fallida",
    "publicacion_incierta",
    "ubicacion_fallida",
    "no_encontrado",
  ];
  it("cada código tiene su texto en inglés y conserva el código", () => {
    for (const c of PUBLICAR) {
      expect(CODIGOS_TRADUCIDOS, c).toContain(c);
      const r = traducirError({ codigo: c, mensaje: "Mensaje del servidor en español." }, "en", "/api/publicaciones");
      expect(r.codigo).toBe(c);
      expect(r.mensaje, c).not.toBe("Mensaje del servidor en español.");
      expect(r.mensaje, c).not.toMatch(/[áéíóúñ¿¡«»]/i);
    }
  });
  it("en español sigue el mensaje del servidor (con su detalle, p. ej. la cuenta)", () => {
    const e = { codigo: "cuenta_inactiva", mensaje: "@marca está pausada. Actívala antes de publicar." };
    expect(traducirError(e, "es", "/api/publicaciones/vista-previa")).toEqual(e);
  });
});

describe("llamar traduce el error según mclips_idioma", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function preparar(idioma: string | null) {
    vi.stubGlobal("localStorage", { getItem: (k: string) => (k === "mclips_idioma" ? idioma : null) });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: { codigo: "no_encontrado", mensaje: "No existe ese clip." } }), { status: 404 })),
    );
  }

  it("en inglés devuelve el mensaje en inglés", async () => {
    preparar("en");
    const r = await llamar("/api/clips/NO");
    expect(r.error?.codigo).toBe("no_encontrado");
    expect(r.error?.mensaje).not.toBe("No existe ese clip.");
    expect(r.error?.mensaje).toMatch(/not found|doesn't exist|does not exist/i);
    expect(r.estado).toBe(404);
  });

  it("en español (o sin preferencia) deja el del servidor", async () => {
    preparar("es");
    expect((await llamar("/api/clips/NO")).error?.mensaje).toBe("No existe ese clip.");
    preparar(null);
    expect((await llamar("/api/clips/NO")).error?.mensaje).toBe("No existe ese clip.");
  });
});

describe("M1 · regla 40: mensaje_en del servidor", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const e = {
    codigo: "demasiados_intentos",
    mensaje: "Demasiados intentos. Vuelve a probar en 15 minutos.",
    mensaje_en: "Too many attempts. Try again in 15 minutes.",
  };

  it("en inglés usa mensaje_en si el servidor lo trae", () => {
    expect(traducirError(e, "en", "/api/sesion").mensaje).toBe(e.mensaje_en);
    expect(traducirError(e, "en", "/api/sesion/recuperar").mensaje).toBe(e.mensaje_en);
  });

  it("en español deja el mensaje en español", () => {
    expect(traducirError(e, "es", "/api/sesion").mensaje).toBe(e.mensaje);
  });

  it("sin mensaje_en, demasiados_intentos también sale en inglés", () => {
    const r = traducirError({ codigo: "demasiados_intentos", mensaje: "Demasiados intentos." }, "en", "/api/sesion");
    expect(r.mensaje).toMatch(/attempts/i);
    expect(r.mensaje).not.toMatch(/[áéíóúñ¿¡]/i);
  });

  it("la pantalla de entrada (llamar) enseña mensaje_en con la interfaz en inglés", async () => {
    vi.stubGlobal("localStorage", { getItem: (k: string) => (k === "mclips_idioma" ? "en" : null) });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: { ...e, reintentar_en_s: 900 } }), { status: 429 })));
    const r = await llamar("/api/sesion", { metodo: "POST", cuerpo: {} });
    expect(r.estado).toBe(429);
    expect(r.error?.mensaje).toBe(e.mensaje_en);
  });
});
