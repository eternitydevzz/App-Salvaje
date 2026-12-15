// A5 · Texto legible de un tipo de actividad («qué» en Logs). El tipo es el código que guarda registrarActividad
// (por ejemplo «sesion.crear_cuenta»); su texto vive en textos.ts como «a5.act.sesion_crear_cuenta», en es y en.
// Si llega un tipo que aún no tiene texto, se enseña el código tal cual: así no se rompe nada si mañana aparece uno nuevo.
import { TEXTOS, type IdiomaInterfaz } from "@/i18n/textos";

export function claveActividad(tipo: string): string {
  return `a5.act.${tipo.replace(/\./g, "_")}`;
}

export function textoActividad(tipo: string, idioma: IdiomaInterfaz): string {
  const textos = TEXTOS[idioma] as Record<string, string> | undefined;
  return textos?.[claveActividad(tipo)] || tipo;
}
