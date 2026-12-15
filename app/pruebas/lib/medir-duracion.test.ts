// P8: la duración de un vídeo se mide en un solo sitio (`medirDuracion` de brutos.ts) y estilos.ts la reutiliza sin cambiar la regla 26.
import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import * as brutos from "@/lib/brutos";

let carpeta: string;
beforeAll(() => {
  carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-medir-"));
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=180x320:rate=10", "-t", "2", "-c:v", "libx264", "-pix_fmt", "yuv420p", path.join(carpeta, "v.mp4")]);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440", "-t", "2", "-c:a", "aac", path.join(carpeta, "a.m4a")]);
  fs.writeFileSync(path.join(carpeta, "x.mp4"), "no es un vídeo");
}, 60_000);

describe("medirDuracion (exportada de brutos.ts)", () => {
  it("mide un mp4 con vídeo y da null con un audio suelto o algo que no es vídeo", async () => {
    expect(typeof brutos.medirDuracion).toBe("function");
    const d = await brutos.medirDuracion(path.join(carpeta, "v.mp4"));
    expect(d).toBeGreaterThan(1.5);
    expect(d).toBeLessThan(2.5);
    expect(await brutos.medirDuracion(path.join(carpeta, "a.m4a"))).toBeNull();
    expect(await brutos.medirDuracion(path.join(carpeta, "x.mp4"))).toBeNull();
  });

  it("estilos.ts ya no lleva su propia medida con ffprobe", () => {
    const fuente = fs.readFileSync(path.resolve(__dirname, "../../src/lib/estilos.ts"), "utf8");
    expect(fuente).not.toMatch(/ffprobe/);
    expect(fuente).toMatch(/medirDuracion/);
  });
});
