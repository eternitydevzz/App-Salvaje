// Diseño 2026-12-13 estilo-desde-enlace §3: para copiar un Reel, Claude lee los fotogramas con la herramienta Read,
// solo en la carpeta de referencia del estilo (--add-dir). Nada más se le abre.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { prepararApp } from "../ayuda";
import { fijarEjecutorIA, pedirJsonAClaude } from "@/lib/ia";
import type { Ejecutor } from "@/integraciones/comun/ejecutor";
import type Database from "better-sqlite3";

let db: Database.Database;
let ids: { marca_id: string; persona_id: string };
let llamadas: string[][];

beforeEach(() => {
  ({ db } = prepararApp());
  ids = { marca_id: "M", persona_id: "P" };
  llamadas = [];
  const falso: Ejecutor = async (_p, args) => {
    if (args.includes("--version")) return { codigo: 0, salida: "2.1.337 (Claude Code)" };
    if (args[0] === "auth") return { codigo: 0, salida: JSON.stringify({ loggedIn: true }) };
    llamadas.push(args);
    return { codigo: 0, salida: '{"vale": true}', stdout: '{"vale": true}' };
  };
  fijarEjecutorIA(falso);
});
afterEach(() => fijarEjecutorIA(null));

describe("pedirJsonAClaude con Read y carpetas", () => {
  it("pasa --tools Read, --allowedTools Read y --add-dir con la carpeta", async () => {
    const r = await pedirJsonAClaude(db, ids, "estilos.enlace", "mira", { herramientas: ["Read"], carpetas: ["/tmp/ref"] });
    expect(r).toEqual({ vale: true });
    const a = llamadas[0];
    expect(a[a.indexOf("--tools") + 1]).toBe("Read");
    expect(a[a.indexOf("--allowedTools") + 1]).toBe("Read");
    expect(a[a.indexOf("--add-dir") + 1]).toBe("/tmp/ref");
  });

  it("sin carpetas no hay --add-dir", async () => {
    await pedirJsonAClaude(db, ids, "x", "mira");
    expect(llamadas[0]).not.toContain("--add-dir");
  });
});
