import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buscarMigraciones } from "@/lib/base";

describe("carpeta de migraciones sin MCLIPS_MIGRACIONES", () => {
  it("sube desde la carpeta de arranque hasta encontrar <repo>/migraciones con archivos .sql", () => {
    const repo = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-repo-"));
    fs.mkdirSync(path.join(repo, "migraciones"));
    fs.writeFileSync(path.join(repo, "migraciones", "0001_inicial.sql"), "");
    const hondo = path.join(repo, "app", ".next", "standalone", "app");
    fs.mkdirSync(hondo, { recursive: true });
    fs.mkdirSync(path.join(repo, "app", "migraciones")); // vacía: no vale
    expect(buscarMigraciones(hondo)).toBe(path.join(repo, "migraciones"));
    expect(buscarMigraciones(path.join(repo, "app"))).toBe(path.join(repo, "migraciones"));
  });

  it("si no la encuentra devuelve <cwd>/../migraciones (el error dirá esa ruta)", () => {
    const suelto = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-suelto-"));
    expect(buscarMigraciones(suelto)).toBe(path.resolve(suelto, "..", "migraciones"));
  });
});
