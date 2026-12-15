// GET /api/sistema/requisitos (regla 35): qué programas faltan en este Mac y cómo arreglarlo. Solo lectura, sin actividad.
import { ok, conSesion } from "@/lib/api";
import { comprobarRequisitos } from "@/lib/requisitos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("sistema.requisitos", async () => ok({ requisitos: await comprobarRequisitos() }));
