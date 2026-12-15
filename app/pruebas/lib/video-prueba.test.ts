// Los vídeos de prueba se fabrican con ffmpeg una sola vez y se reutilizan entre archivos y pasadas (con el Mac cargado,
// codificarlos en cada beforeAll pasaba de los 10 s del hook). La clave es lo que se le pide a ffmpeg.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { videoDePrueba } from "../video-prueba";

const ARGS = ["-f", "lavfi", "-i", "color=c=red:s=32x32:r=5", "-t", "1", "-c:v", "libx264", "-pix_fmt", "yuv420p"];

describe("videoDePrueba", () => {
  it("fabrica el vídeo con esos argumentos y la segunda vez devuelve el mismo archivo sin volver a codificarlo", () => {
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-video-prueba-"));
    const a = videoDePrueba(ARGS, { carpeta });
    expect(path.dirname(a)).toBe(carpeta);
    const dur = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", a], { encoding: "utf8" }));
    expect(dur).toBeCloseTo(1, 0);
    const marca = fs.statSync(a).mtimeMs;
    expect(videoDePrueba(ARGS, { carpeta })).toBe(a);
    expect(fs.statSync(a).mtimeMs).toBe(marca);
    // Otros argumentos, otro archivo; y no quedan temporales a medias.
    const b = videoDePrueba([...ARGS.slice(0, 5), "2", ...ARGS.slice(6)], { carpeta });
    expect(b).not.toBe(a);
    expect(fs.readdirSync(carpeta).sort()).toEqual([path.basename(a), path.basename(b)].sort());
  });
  it("respeta la extensión pedida", () => {
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-video-prueba-"));
    expect(videoDePrueba(["-f", "lavfi", "-i", "sine=frequency=440", "-t", "1"], { carpeta, extension: "wav" })).toMatch(/\.wav$/);
  });
});
