// Qué conexiones se enseñan en Bienvenida y Ajustes (FR-003). ElevenLabs, HeyGen y VoiceStudio están fuera de la v1
// (decisión del dueño, hallazgo 5 del ensayo R3-11): el código y la API siguen, pero no se ofrecen en pantalla.
// Codex sí está en la v1 (imágenes de los carruseles), pero usa la sesión de la propia persona: no tiene clave que
// pedir aquí, así que tampoco se enseña.
import type { ConexionPublica } from "@/contratos/tipos";

export const SERVICIOS_FUERA_V1: readonly string[] = ["codex", "elevenlabs", "heygen", "voicestudio"];

export function conexionesVisibles(lista: ConexionPublica[]): ConexionPublica[] {
  return lista.filter((c) => !SERVICIOS_FUERA_V1.includes(c.servicio));
}

/** ¿La cuenta ya pasó el onboarding? Solo Claude es obligatorio: con su conexión probada, al entrar se va a Inicio
 *  (hallazgo 2 del recorrido del 12-dic). */
export function yaConfigurada(conexiones: { servicio: string; estado: string }[]): boolean {
  return conexiones.some((c) => c.servicio === "claude" && c.estado === "probada");
}

/** La clave de recuperación solo se enseña una vez: mientras está en pantalla sin marcar «la he guardado», el navegador
 *  avisa antes de recargar o cerrar (hallazgo 2 del recorrido del 12-dic). */
export function avisarAntesDeSalir(paso: string, hayClave: boolean, guardada: boolean): boolean {
  return paso === "clave" && hayClave && !guardada;
}
