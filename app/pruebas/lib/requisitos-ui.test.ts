// N1 · Onboarding y Sistema: la lista de requisitos (regla 35) y la orden para conectar Claude/Codex (regla 34).
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProveedorIdioma } from "@/componentes/Idioma";
import { AyudaConectar, VistaRequisitos } from "@/componentes/Onboarding";
import { traducir } from "@/i18n/textos";

const pintar = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(ProveedorIdioma, null, el));

const REQUISITOS = [
  { id: "ffmpeg", ok: true, detalle: "ffmpeg 7.1.1", como_arreglar: null },
  { id: "ffprobe", ok: true, detalle: "ffprobe 7.1.1", como_arreglar: null },
  { id: "python", ok: false, detalle: "Python 3.12.8 sin estos paquetes: cv2.", como_arreglar: "Ejecuta «Instalar Maestria Clips.command»: prepara Python." },
  { id: "whisper", ok: true, detalle: "whisper-cli con el modelo /x/ggml-small.bin", como_arreglar: null },
  { id: "yt_dlp", ok: false, detalle: "yt-dlp no está instalado.", como_arreglar: "Ejecuta «Instalar Maestria Clips.command» o, en Terminal: brew install yt-dlp" },
  { id: "claude", ok: true, detalle: "Claude Code 2.1.337", como_arreglar: null },
] as const;

describe("VistaRequisitos", () => {
  it("enseña lo que falta en aviso, con qué falta y cómo arreglarlo, y lo que está bien con su versión", () => {
    const html = pintar(createElement(VistaRequisitos, { requisitos: [...REQUISITOS], alRecargar: () => {} }));
    expect(html).toContain(traducir("es", "n1.req_faltan", { n: 2 }));
    expect(html).toContain("sin estos paquetes: cv2");
    expect(html).toContain("brew install yt-dlp");
    expect(html).toContain("Claude Code 2.1.337");
    expect(html).toContain("yt-dlp");
    expect(html.match(/chip aviso/g)?.length).toBe(2);
    expect(html.match(/chip ok/g)?.length).toBe(4);
    expect(html).toContain(traducir("es", "n1.req_otra_vez"));
  });

  it("si está todo, lo dice", () => {
    const todo = REQUISITOS.map((r) => ({ ...r, ok: true, como_arreglar: null }));
    const html = pintar(createElement(VistaRequisitos, { requisitos: todo, alRecargar: () => {} }));
    expect(html).toContain(traducir("es", "n1.req_todo"));
    expect(html).not.toContain("chip aviso");
  });
});

describe("AyudaConectar", () => {
  it("Claude: la orden de Terminal para entrar con la cuenta", () => {
    const html = pintar(createElement(AyudaConectar, { servicio: "claude" }));
    expect(html).toContain(traducir("es", "n1.con_terminal"));
    expect(html).toContain("<code");
    expect(html).toContain("claude auth login --claudeai");
  });

  it("Codex: «codex login»", () => {
    expect(pintar(createElement(AyudaConectar, { servicio: "codex" }))).toContain("codex login");
  });

  it("FR-043: la fila del navegador sale con su nombre, no con el id", () => {
    const fila = { id: "navegador", ok: false, detalle: "No hay navegador para las capturas.", como_arreglar: "Instala Google Chrome (google.com/chrome) o, en Terminal: npx hyperframes browser ensure" };
    const html = pintar(createElement(VistaRequisitos, { requisitos: [...REQUISITOS, fila], alRecargar: () => {} }));
    expect(html).toContain(`<b class="min-w-[110px]">${traducir("es", "n1.req_nombre_navegador")}</b>`);
    expect(html).toContain("hyperframes browser ensure");
    for (const k of ["n1.req_nombre_navegador", "n1.req_arreglo_navegador"] as const) {
      expect(traducir("en", k)).not.toBe(k);
      expect(traducir("en", k)).not.toBe(traducir("es", k));
    }
    expect(traducir("en", "n1.req_arreglo_navegador")).toContain("hyperframes browser ensure");
  });

  it("los textos nuevos existen en los dos idiomas", () => {
    for (const k of ["n1.con_terminal", "n1.req_titulo", "n1.req_sub", "n1.req_todo", "n1.req_otra_vez", "n1.req_falta", "n1.req_bien"] as const) {
      expect(traducir("en", k)).not.toBe(k);
      expect(traducir("en", k)).not.toBe(traducir("es", k));
    }
  });
});
