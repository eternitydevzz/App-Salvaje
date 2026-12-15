// FR-043 (regla 46): navegador sin ventana para capturar las páginas oficiales y leer su texto. Sin dependencias:
// Google Chrome si está instalado y, si no, el Chromium (chrome-headless-shell) que ya descarga HyperFrames para los reels.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ejecutorReal, type Ejecutor } from "@/integraciones/comun/ejecutor";

export const CHROME_MAC = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TIEMPO_MAXIMO_MS = 45_000;
/** Lo que se le pasa a Claude de cada página: suficiente para comparar, sin llenar el prompt. */
export const TOPE_TEXTO_PAGINA = 6000;

const esArchivo = (r: string) => {
  try {
    return fs.statSync(r).isFile();
  } catch {
    return false;
  }
};
const listarCarpeta = (d: string) => {
  try {
    return fs.readdirSync(d);
  } catch {
    return [];
  }
};

export interface OpcionesBuscar {
  existe?: (ruta: string) => boolean;
  listar?: (carpeta: string) => string[];
  home?: string;
  entorno?: Record<string, string | undefined>;
}

/** Compara «mac_arm-158.0.8127.88» por sus números. */
function porVersion(a: string, b: string): number {
  const n = (s: string) => (s.match(/\d+/g) ?? []).map(Number);
  const x = n(a), y = n(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}

/** El navegador para las capturas: MCLIPS_NAVEGADOR, Google Chrome o el Chromium más nuevo de HyperFrames; null si no hay. */
export function buscarNavegador(o: OpcionesBuscar = {}): string | null {
  const existe = o.existe ?? esArchivo;
  const listar = o.listar ?? listarCarpeta;
  const entorno = o.entorno ?? process.env;
  const home = o.home ?? os.homedir();
  if (entorno.MCLIPS_NAVEGADOR && existe(entorno.MCLIPS_NAVEGADOR)) return entorno.MCLIPS_NAVEGADOR;
  if (existe(CHROME_MAC)) return CHROME_MAC;
  const base = path.join(home, ".cache", "hyperframes", "chrome", "chrome-headless-shell");
  for (const v of [...listar(base)].sort(porVersion).reverse()) {
    const ruta = path.join(base, v, "chrome-headless-shell-mac-arm64", "chrome-headless-shell");
    if (existe(ruta)) return ruta;
  }
  return null;
}

/**
 * Seguridad A8 (SSRF local): una página oficial tiene un dominio con punto. Nunca este equipo (localhost, *.localhost),
 * la red de casa (*.local, nombres sin punto como «router») ni una IP suelta: el analizador de URL ya convierte
 * 2130706433 o 0x7f000001 en 127.0.0.1 y las IPv6 llegan entre corchetes. Solo mira el nombre; no resuelve el DNS.
 */
function esDominioPublico(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/\.$/, "");
  if (h.startsWith("[")) return false; // IPv6 literal
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return false; // IPv4 literal (ya normalizada)
  if (!h.includes(".")) return false; // localhost, router, nombres de la red local
  if (h.endsWith(".localhost") || h.endsWith(".local")) return false;
  return true;
}

/** La URL limpia si es http(s) con dominio público y sin espacios; si no, null (nunca file:, javascript:, una opción ni este equipo). */
export function urlCapturable(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const v = valor.trim();
  if (!/^https?:\/\/\S+$/i.test(v)) return null;
  try {
    const u = new URL(v);
    if ((u.protocol !== "http:" && u.protocol !== "https:") || !u.hostname) return null;
    if (!esDominioPublico(u.hostname)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export interface OpcionesNavegador {
  navegador: string;
  ejecutor?: Ejecutor;
}

/** Banderas comunes: sin ventana, perfil propio y de usar y tirar (no toca el Chrome de la persona). */
function banderas(perfil: string): string[] {
  return ["--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--mute-audio", `--user-data-dir=${perfil}`];
}

async function conPerfil<T>(fn: (perfil: string) => Promise<T>): Promise<T> {
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), "mclips-navegador-"));
  try {
    return await fn(perfil);
  } finally {
    fs.rmSync(perfil, { recursive: true, force: true });
  }
}

/** Captura la página en un JPG de 1920×1080 (lo que espera la capa `window` de reelkit). true si quedó la imagen. */
export async function capturarPagina(url: string, destino: string, o: OpcionesNavegador): Promise<boolean> {
  const limpia = urlCapturable(url);
  if (!limpia) return false;
  const ejecutor = o.ejecutor ?? ejecutorReal;
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  await conPerfil((perfil) =>
    ejecutor(o.navegador, [...banderas(perfil), "--hide-scrollbars", "--window-size=1920,1080", "--virtual-time-budget=8000", `--screenshot=${destino}`, limpia], { timeoutMs: TIEMPO_MAXIMO_MS }),
  );
  return esArchivo(destino);
}

const ENTIDADES: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", euro: "€", laquo: "«", raquo: "»" };

/** Texto visible de un HTML: fuera scripts, estilos y etiquetas; entidades resueltas y espacios juntos. */
export function textoDeHtml(html: string): string {
  return html
    .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : m;
      }
      return ENTIDADES[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** Texto de la página ya cargada (DOM tras ejecutar su JavaScript), recortado; null si no se pudo. */
export async function textoDePagina(url: string, o: OpcionesNavegador): Promise<string | null> {
  const limpia = urlCapturable(url);
  if (!limpia) return null;
  const ejecutor = o.ejecutor ?? ejecutorReal;
  const r = await conPerfil((perfil) => ejecutor(o.navegador, [...banderas(perfil), "--virtual-time-budget=8000", "--dump-dom", limpia], { timeoutMs: TIEMPO_MAXIMO_MS, maxBuffer: 20 * 1024 * 1024 }));
  if (r.fallo || r.codigo !== 0) return null;
  const texto = textoDeHtml(r.stdout ?? r.salida).slice(0, TOPE_TEXTO_PAGINA).trim();
  return texto || null;
}
