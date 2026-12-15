// F7 (V2-FR-060): validador de la carpeta de un estilo antes de enseñarlo en el menú o publicarlo en el central.
import { describe, it, expect, beforeEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validarCarpetaEstilo, TOPE_CARPETA_BYTES } from "@/lib/estilos-validador";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-estilo-"));
  fs.writeFileSync(path.join(dir, "spec.json"), JSON.stringify({ brand: { accent: "#2b59d1" } }));
});

describe("validarCarpetaEstilo", () => {
  it("una carpeta buena pasa y lista lo que se publica, sin vídeos", () => {
    fs.writeFileSync(path.join(dir, "muestra.mp4"), Buffer.alloc(1000));
    fs.writeFileSync(path.join(dir, "transcripcion.json"), JSON.stringify({ palabras: [{ texto: "hola", inicio: 0, fin: 0.4 }] }));
    fs.writeFileSync(path.join(dir, "analisis.json"), JSON.stringify({ url: "https://x" }));
    const r = validarCarpetaEstilo(dir);
    expect(r.ok).toBe(true);
    expect(r.motivos).toEqual([]);
    expect(r.archivos.map((a) => a.relativa).sort()).toEqual(["analisis.json", "spec.json", "transcripcion.json"]);
    expect(r.omitidos).toEqual(["muestra.mp4"]);
    expect(r.archivos.find((a) => a.relativa === "spec.json")!.tipo).toBe("application/json");
  });

  it("sin carpeta o sin spec.json no pasa", () => {
    expect(validarCarpetaEstilo(path.join(dir, "no-existe")).ok).toBe(false);
    fs.rmSync(path.join(dir, "spec.json"));
    const r = validarCarpetaEstilo(dir);
    expect(r.ok).toBe(false);
    expect(r.motivos.join(" ")).toMatch(/spec\.json/);
  });

  it("un estilo roto a propósito (spec que no es JSON) no pasa", () => {
    fs.writeFileSync(path.join(dir, "spec.json"), "{ esto no es json");
    const r = validarCarpetaEstilo(dir);
    expect(r.ok).toBe(false);
    expect(r.motivos.join(" ")).toMatch(/spec\.json/);
  });

  it("un spec que es una lista, otro JSON roto o una transcripción sin formato no pasan", () => {
    fs.writeFileSync(path.join(dir, "spec.json"), "[1, 2]");
    expect(validarCarpetaEstilo(dir).ok).toBe(false);
    fs.writeFileSync(path.join(dir, "spec.json"), "{}");
    fs.writeFileSync(path.join(dir, "analisis.json"), "{ roto");
    expect(validarCarpetaEstilo(dir).ok).toBe(false);
    fs.writeFileSync(path.join(dir, "analisis.json"), "{}");
    fs.writeFileSync(path.join(dir, "transcripcion.json"), JSON.stringify({ palabras: "no" }));
    expect(validarCarpetaEstilo(dir).ok).toBe(false);
  });

  it("cada hueco de captura del spec necesita su imagen de verdad", () => {
    fs.writeFileSync(path.join(dir, "spec.json"), JSON.stringify({ scenes: [{ layers: [{ type: "window", img: "pagina_oficial" }] }] }));
    expect(validarCarpetaEstilo(dir).motivos.join(" ")).toMatch(/pagina_oficial/);
    fs.mkdirSync(path.join(dir, "capturas"));
    fs.writeFileSync(path.join(dir, "capturas", "pagina_oficial.png"), "no soy un png");
    expect(validarCarpetaEstilo(dir).ok).toBe(false);
    fs.writeFileSync(path.join(dir, "capturas", "pagina_oficial.png"), PNG);
    const r = validarCarpetaEstilo(dir);
    expect(r.ok).toBe(true);
    expect(r.archivos.map((a) => a.relativa)).toContain("capturas/pagina_oficial.png");
  });

  it("más de 20 MB sin contar los vídeos no pasa", () => {
    expect(TOPE_CARPETA_BYTES).toBe(20 * 1024 * 1024);
    fs.mkdirSync(path.join(dir, "capturas"));
    fs.writeFileSync(path.join(dir, "capturas", "grande.png"), Buffer.concat([PNG, Buffer.alloc(TOPE_CARPETA_BYTES)]));
    const r = validarCarpetaEstilo(dir);
    expect(r.ok).toBe(false);
    expect(r.motivos.join(" ")).toMatch(/20 MB/);
  });

  it("un enlace simbólico no pasa (podría sacar archivos de fuera de la carpeta)", () => {
    fs.symlinkSync("/etc/hosts", path.join(dir, "notas.txt"));
    expect(validarCarpetaEstilo(dir).ok).toBe(false);
  });

  it("un motor que no existe no pasa", () => {
    expect(validarCarpetaEstilo(dir, { motor: "remotion" }).ok).toBe(false);
    expect(validarCarpetaEstilo(dir, { motor: "reelkit" }).ok).toBe(true);
  });
});
