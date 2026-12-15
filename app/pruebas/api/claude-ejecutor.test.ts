// El ejecutor de `claude -p`: stdout y stderr por separado, y mensajes claros con la cuota agotada o la sesión caducada
// (mismos códigos: 502 respuesta_invalida y 409 claude_no_conectado). Nunca se llama a `claude` de verdad.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prepararApp, peticion } from "../ayuda";
import * as sesion from "@/app/api/sesion/route";
import { fijarEjecutorIA, pedirJsonAClaude } from "@/lib/ia";
import { ejecutorReal, type Ejecutor, type ResultadoEjecucion } from "@/integraciones/comun/ejecutor";
import { ErrorApiLocal } from "@/lib/api";
import type Database from "better-sqlite3";

let db: Database.Database;
let ids: { marca_id: string; persona_id: string };
const SITIO = "POST /api/guiones";

function claudeFalso(respuesta: ResultadoEjecucion): Ejecutor {
  return async (_programa, args) => {
    if (args.includes("--version")) return { codigo: 0, salida: "2.1.337 (Claude Code)" };
    if (args[0] === "auth") return { codigo: 0, salida: JSON.stringify({ loggedIn: true }) };
    return respuesta;
  };
}
async function errorDe(p: Promise<unknown>): Promise<ErrorApiLocal> {
  try {
    await p;
  } catch (e) {
    return e as ErrorApiLocal;
  }
  throw new Error("se esperaba un error");
}
const errores = () => db.prepare("SELECT texto FROM error_app").all() as { texto: string }[];

beforeEach(async () => {
  ({ db } = prepararApp());
  await sesion.POST(peticion("POST", "/api/sesion", { cuerpo: { email: "ana@ejemplo.com", contrasena: "contrasena-larga" } }));
  ids = { marca_id: (db.prepare("SELECT id FROM marca").get() as { id: string }).id, persona_id: (db.prepare("SELECT id FROM persona").get() as { id: string }).id };
});
afterEach(() => fijarEjecutorIA(null));

describe("ejecutorReal", () => {
  it("separa stdout y stderr (y sigue dando salida con los dos)", async () => {
    const r = await ejecutorReal("/bin/sh", ["-c", "echo fuera; echo aviso >&2"]);
    expect(r.codigo).toBe(0);
    expect(r.stdout).toBe("fuera");
    expect(r.stderr).toBe("aviso");
    expect(r.salida).toContain("fuera");
  });

  it("también los separa cuando el programa acaba con error", async () => {
    const r = await ejecutorReal("/bin/sh", ["-c", "echo algo; echo mal >&2; exit 3"]);
    expect(r.codigo).toBe(3);
    expect(r.stdout).toBe("algo");
    expect(r.stderr).toBe("mal");
  });

  it("cierra stdin del programa: `claude -p` no espera 3 s a una entrada que no llega", async () => {
    // `cat` lee stdin hasta el final: con stdin abierto se queda esperando hasta el tiempo máximo.
    const r = await ejecutorReal("/bin/sh", ["-c", "cat > /dev/null; echo listo"], { timeoutMs: 2_000 });
    expect(r.fallo).toBeUndefined();
    expect(r.stdout).toBe("listo");
  });
});

describe("pedirJsonAClaude con el ejecutor de claude -p", () => {
  it("lee el JSON de stdout aunque stderr traiga avisos con llaves", async () => {
    fijarEjecutorIA(claudeFalso({ codigo: 0, stdout: '{"texto":"hola"}', stderr: "aviso {raro}", salida: '{"texto":"hola"}aviso {raro}' }));
    expect(await pedirJsonAClaude(db, ids, SITIO, "x")).toEqual({ texto: "hola" });
  });

  it("cuota agotada (código 1) → 502 respuesta_invalida con un mensaje claro y queda en Logs", async () => {
    const msg = "Claude AI usage limit reached|1765400000";
    fijarEjecutorIA(claudeFalso({ codigo: 1, stdout: "", stderr: msg, salida: msg }));
    const e = await errorDe(pedirJsonAClaude(db, ids, SITIO, "x"));
    expect(e.codigo).toBe("respuesta_invalida");
    expect(e.estado).toBe(502);
    expect(e.message).toMatch(/cuota/i);
    expect(errores()[0].texto).toContain("cuota");
  });

  it("cuota agotada aunque salga con código 0 (el aviso llega como texto) → 502 con el mensaje de cuota", async () => {
    const msg = "5-hour limit reached ∙ resets 3pm";
    fijarEjecutorIA(claudeFalso({ codigo: 0, stdout: msg, stderr: "", salida: msg }));
    const e = await errorDe(pedirJsonAClaude(db, ids, SITIO, "x"));
    expect(e.codigo).toBe("respuesta_invalida");
    expect(e.message).toMatch(/cuota/i);
    expect(e.message).toContain("resets 3pm");
  });

  it("el aviso real de cuota semanal (2026-12-09) → 502 con el mensaje de cuota y el aviso de Claude", async () => {
    const msg = "You've hit your weekly limit · resets Dec 11 at 9pm";
    for (const codigo of [1, 0]) {
      fijarEjecutorIA(claudeFalso({ codigo, stdout: msg, stderr: "", salida: msg }));
      const e = await errorDe(pedirJsonAClaude(db, ids, SITIO, "x"));
      expect(e.estado).toBe(502);
      expect(e.message).toMatch(/cuota/i);
      expect(e.message).toContain("resets Dec 11 at 9pm");
    }
  });

  it("sesión caducada → 409 claude_no_conectado con las instrucciones para conectar", async () => {
    for (const msg of ["Invalid API key · Please run /login", "OAuth token has expired. Please obtain a new token or refresh your existing token."]) {
      fijarEjecutorIA(claudeFalso({ codigo: 1, stdout: msg, stderr: "", salida: msg }));
      const e = await errorDe(pedirJsonAClaude(db, ids, SITIO, "x"));
      expect(e.codigo, msg).toBe("claude_no_conectado");
      expect(e.estado).toBe(409);
      expect(e.message).toContain("claude auth login --claudeai");
    }
  });

  it("un fallo cualquiera sigue siendo el 502 genérico", async () => {
    fijarEjecutorIA(claudeFalso({ codigo: 2, stdout: "", stderr: "algo raro", salida: "algo raro" }));
    const e = await errorDe(pedirJsonAClaude(db, ids, SITIO, "x"));
    expect(e.codigo).toBe("respuesta_invalida");
    expect(e.message).toBe("Claude no pudo responder. Inténtalo otra vez.");
  });

  it("un guion que habla de «limit» no se toma por cuota agotada si llega en JSON", async () => {
    const j = '{"texto":"Tu límite: usage limit reached en tu cabeza"}';
    fijarEjecutorIA(claudeFalso({ codigo: 0, stdout: j, stderr: "", salida: j }));
    expect((await pedirJsonAClaude(db, ids, SITIO, "x")).texto).toContain("usage limit");
  });
});
