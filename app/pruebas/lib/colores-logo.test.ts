// Cambiar de marca fácil (14-dic): de un logo se sacan sus colores para el branding (accent = el color vivo más presente,
// subido de luz si es tan oscuro que no se leería sobre el vídeo; ink = el más oscuro). Sin dependencias: ffmpeg.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { BRANDING_MAESTRIA, coloresDeLogo, luminancia } from "@/lib/colores-logo";

function logo(filtro: string): string {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "logo-")), "logo.png");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", filtro, "-frames:v", "1", f]);
  return f;
}

describe("coloresDeLogo", () => {
  it("un logo rojo y negro: accent rojo, ink negro", async () => {
    const c = await coloresDeLogo(logo("color=c=0xE0201A:s=120x80,drawbox=x=0:y=0:w=120:h=30:color=0x101010:t=fill"));
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.accent.slice(i, i + 2), 16));
    expect(Math.abs(r - 0xe0) + Math.abs(g - 0x20) + Math.abs(b - 0x1a)).toBeLessThan(16); // el rojo del logo
    expect(luminancia(c.ink)).toBeLessThan(0.01); // el negro del logo
    expect(c.good).toBe(BRANDING_MAESTRIA.good);
  });

  it("un azul marino muy oscuro se aclara para que se lea sobre el vídeo", async () => {
    const c = await coloresDeLogo(logo("color=c=0x0A1E6E:s=100x100"));
    expect(luminancia(c.accent)).toBeGreaterThan(0.12);
  });

  it("un logo sin color (blanco y gris) o ilegible: los de Maestria", async () => {
    expect(await coloresDeLogo(logo("color=c=0xF0F0F0:s=50x50"))).toEqual(BRANDING_MAESTRIA);
    expect(await coloresDeLogo("/no/existe.png")).toEqual(BRANDING_MAESTRIA);
  });
});
