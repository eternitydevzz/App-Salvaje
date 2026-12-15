// GET /api/sistema: versión de la app y estado básico.
import { ok, conSesion } from "@/lib/api";
import { versionDeLaApp } from "@/lib/sistema";
import { carpetaDatos } from "@/lib/base";
import { simulando } from "@/lib/conexiones";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = conSesion("sistema.leer", async () => ok({ version: versionDeLaApp(), carpeta_datos: carpetaDatos(), node: process.version, plataforma: process.platform, simulando: simulando() }));
