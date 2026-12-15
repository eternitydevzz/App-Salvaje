// Ensayo de F10 (11-dic): tras `npm install` en el Mac del cliente, npm añadía "hasInstallScript": true a
// app/package-lock.json y «Actualizar» se paraba con «Hay cambios locales». El lock guardado tiene que estar como lo
// deja npm: todo paquete instalado con scripts de instalación (o binding.gyp) lleva hasInstallScript en el lock.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const RAIZ = path.join(__dirname, "../../..");

function sinMarca(carpeta: string): string[] {
  const lock = JSON.parse(fs.readFileSync(path.join(RAIZ, carpeta, "package-lock.json"), "utf8")) as { packages: Record<string, { hasInstallScript?: boolean; link?: boolean }> };
  const faltan: string[] = [];
  for (const [ruta, entrada] of Object.entries(lock.packages)) {
    if (!ruta.startsWith("node_modules/") || entrada.link) continue;
    const dir = path.join(RAIZ, carpeta, ruta);
    const pj = path.join(dir, "package.json");
    if (!fs.existsSync(pj)) continue; // opcional de otra plataforma: npm no lo instaló
    const scripts = (JSON.parse(fs.readFileSync(pj, "utf8")) as { scripts?: Record<string, string> }).scripts ?? {};
    const tiene = ["preinstall", "install", "postinstall"].some((s) => s in scripts) || fs.existsSync(path.join(dir, "binding.gyp"));
    if (tiene && !entrada.hasInstallScript) faltan.push(ruta);
  }
  return faltan;
}

describe("package-lock.json tal como lo deja npm (F10)", () => {
  for (const carpeta of ["app", "cli"]) {
    it(`${carpeta}: los paquetes con scripts de instalación llevan hasInstallScript`, () => {
      expect(sinMarca(carpeta)).toEqual([]);
    });
  }
});
