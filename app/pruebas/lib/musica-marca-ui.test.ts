// Música de la marca (diseño 2026-12-14, parte B): sección «Música» de Mi marca. Lista con nombre, duración, reproductor
// (<audio controls> de /api/marca/musica/:id/audio) y borrar con confirmación; «Subir pista» (.mp3, .m4a, .wav) y el aviso
// de derechos. Textos en español y en inglés; las actividades nuevas también tienen su texto en Logs.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { TEXTOS } from "@/i18n/textos";

const fuente = (n: string) => fs.readFileSync(path.resolve(__dirname, "../../src/componentes", n), "utf8");

describe("textos de la sección Música", () => {
  it("en español y en inglés, con el aviso de derechos", () => {
    const es = TEXTOS.es as Record<string, string>, en = TEXTOS.en as Record<string, string>;
    expect(es["mus.titulo"]).toBe("Música");
    expect(en["mus.titulo"]).toBe("Music");
    expect(es["mus.aviso"]).toBe("Usa solo música con derechos para Instagram. Claude la pone de fondo cuando se la pides en el chat.");
    expect(en["mus.aviso"]).toMatch(/rights/);
    expect(es["mus.subir"]).toBe("Subir pista");
    expect(en["mus.subir"]).toBe("Upload track");
    for (const k of ["mus.sub", "mus.vacio", "mus.subiendo", "mus.subida", "mus.grande", "mus.borrar", "mus.borrar_pregunta", "mus.borrar_si", "mus.borrar_no", "mus.borrando", "mus.borrada", "mus.archivo", "mus.escuchar"]) {
      expect(es[k], `es ${k}`).toBeTruthy();
      expect(en[k], `en ${k}`).toBeTruthy();
    }
    expect(es["mus.borrar_pregunta"]).toContain("{nombre}");
    expect(en["mus.borrar_pregunta"]).toContain("{nombre}");
    expect(es["a5.act.marca_subir_musica"]).toBe("Subir una pista de música");
    expect(en["a5.act.marca_subir_musica"]).toBe("Upload a music track");
    expect(es["a5.act.marca_borrar_musica"]).toBeTruthy();
    expect(es["a5.act.marca_listar_musica"]).toBeTruthy();
  });
});

describe("Mi marca lleva la sección Música", () => {
  it("GMarca monta GMusicaMarca", () => {
    expect(fuente("GMarca.tsx")).toMatch(/<GMusicaMarca \/>/);
  });
  it("lista, reproductor, subir y borrar con confirmación", () => {
    const s = fuente("GMusicaMarca.tsx");
    expect(s).toContain('useCarga<{ pistas: PistaPublica[] }>("/api/marca/musica")');
    expect(s).toMatch(/<audio[^>]*controls[^>]*src=\{`\/api\/marca\/musica\/\$\{[^}]+\}\/audio`\}/);
    expect(s).toContain("accept={ACEPTA_MUSICA}");
    expect(s).toContain('fetch("/api/marca/musica", { method: "POST"');
    expect(s).toMatch(/llamar[^(]*\(`\/api\/marca\/musica\/\$\{[^}]+\}`, \{ metodo: "DELETE" \}\)/);
    expect(s).toContain('t("mus.borrar_pregunta"');
    expect(s).toContain('t("mus.aviso")');
    expect(s).toContain("duracionPista(");
  });
});
