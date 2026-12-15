// Enlaces de la barra lateral (F1, como docs/maqueta-v1.html). Cada ruta tiene su carpeta en src/app/<ruta>/page.tsx
// (lo comprueba pruebas/lib/navegacion.test.ts). Fuera de v1 no hay entrada aunque la maqueta la tenga (roles, clientes, pagos…).
import {
  BadgeCheck,
  ChartLine,
  Clapperboard,
  FileText,
  Film,
  FlaskConical,
  GalleryHorizontal,
  KeyRound,
  LayoutDashboard,
  Link2,
  Palette,
  Radar,
  ScrollText,
  Settings,
  TriangleAlert,
  Video,
  type LucideIcon,
} from "lucide-react";
import type { ClaveTexto } from "@/i18n/textos";

/** `contador`: la barra lateral enseña al lado un número (solo «Errores», P4). */
export type EnlaceNav = { href: string; clave: ClaveTexto; icono: LucideIcon; contador?: "errores" };
export type IdGrupoNav = "ideas" | "crear" | "publicar" | "sistema";

export const INICIO: EnlaceNav = { href: "/", clave: "nav.bienvenida", icono: LayoutDashboard };

/** Arriba, sin grupo: Inicio y Mi marca. */
export const SUELTOS: EnlaceNav[] = [INICIO, { href: "/marca", clave: "nav.marca", icono: BadgeCheck }];

export const GRUPOS_NAVEGACION: { id: IdGrupoNav; clave: ClaveTexto; enlaces: EnlaceNav[] }[] = [
  {
    id: "ideas",
    clave: "f1.grupo_ideas",
    enlaces: [
      { href: "/competencia", clave: "nav.competencia", icono: Radar },
      // Los guiones (biblioteca y teleprompter) viven hoy dentro de Vídeos: el enlace baja a su sección.
      { href: "/videos#guiones", clave: "f1.guiones", icono: FileText },
    ],
  },
  {
    id: "crear",
    clave: "nav.grupo_crear",
    enlaces: [
      { href: "/videos", clave: "f1.videos", icono: Video },
      { href: "/versiones", clave: "nav.versiones", icono: Clapperboard },
      { href: "/estilos", clave: "f1.estilos", icono: Palette },
      // C5 (decisión del dueño del 14-dic): los carruseles vuelven a la v1; icono de la maqueta v2.
      { href: "/carruseles", clave: "nav.carruseles", icono: GalleryHorizontal },
    ],
  },
  {
    id: "publicar",
    clave: "nav.grupo_publicar",
    enlaces: [
      { href: "/publicar", clave: "f1.trial_reels", icono: FlaskConical },
      { href: "/cuentas", clave: "nav.cuentas", icono: Link2 },
      { href: "/metricas", clave: "nav.metricas", icono: ChartLine },
      // Diseño 2026-12-14-pantalla-reels: análisis de los reels publicados (inspirado en Arko).
      { href: "/reels", clave: "nav.reels", icono: Film },
    ],
  },
  {
    id: "sistema",
    clave: "f1.grupo_sistema",
    enlaces: [
      { href: "/sistema", clave: "f1.claude_mcp", icono: KeyRound },
      { href: "/logs", clave: "nav.logs", icono: ScrollText },
      { href: "/logs?pestana=errores", clave: "f1.errores", icono: TriangleAlert, contador: "errores" },
      { href: "/ajustes", clave: "nav.ajustes", icono: Settings },
    ],
  },
];

/** Todas las entradas, en el orden en que se ven. */
export const NAVEGACION: EnlaceNav[] = [...SUELTOS, ...GRUPOS_NAVEGACION.flatMap((g) => g.enlaces)];

/** La ruta de la página de un enlace, sin `?pestana=` ni `#ancla`. */
export function rutaDe(href: string): string {
  return href.split(/[?#]/)[0];
}

/**
 * El enlace que se marca con aria-current: el de la ruta, salvo Logs con la pestaña Errores (P4), que marca «Errores».
 * Los enlaces con ancla (Guiones) nunca se marcan: son una sección de otra pantalla. `enlaces`: el menú en uso (v2: el del rol).
 */
export function enlaceActivo(ruta: string, pestana: string | null, enlaces: EnlaceNav[] = NAVEGACION): string | null {
  if (ruta === "/logs" && pestana === "errores") return "/logs?pestana=errores";
  const exacto = enlaces.find((e) => e.href === ruta)?.href;
  if (exacto) return exacto;
  // El detalle de una pantalla del menú (/carruseles/<id>) marca su entrada. Inicio («/») no cuenta.
  return enlaces.find((e) => e.href !== "/" && !/[?#]/.test(e.href) && ruta.startsWith(`${e.href}/`))?.href ?? null;
}

/**
 * Título de la pestaña del navegador (opción d): «<pantalla> · Maestria Clips», así VoiceOver dice en qué pantalla estás.
 * Inicio usa «Inicio» (no el saludo de la cabecera); una ruta sin entrada en el menú, solo «Maestria Clips».
 */
export function tituloDocumento(ruta: string, pestana: string | null, t: (clave: ClaveTexto) => string, enlaces: EnlaceNav[] = NAVEGACION): string {
  const app = t("app.nombre");
  const activo = enlaceActivo(ruta, pestana, enlaces);
  const clave = ruta === "/bienvenida" ? "f6.titulo_bienvenida" : enlaces.find((e) => e.href === activo)?.clave;
  return clave ? `${t(clave)} · ${app}` : app;
}
