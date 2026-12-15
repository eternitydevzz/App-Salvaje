# Plan de implementación: Maestria Clips v1

**Carpeta**: `specs/001-maestria-clips-v1` · **Fecha**: 2026-12-08 (alineado con las decisiones del dueño el 2026-12-11) · **Especificación**: [spec.md](spec.md)

## Resumen

App local para Mac (Windows fuera de la v1) que lleva a una marca desde espiar a la competencia hasta publicar Trial Reels y medirlos. Servidor Next.js en `127.0.0.1` que se abre en el navegador, motores Python con contrato común, SQLite local, CLI `mclips` y MCP por stdio. La v2 (varias personas, servidor central) se apoya en los mismos identificadores y contratos. Ver [research.md](research.md).

## Contexto técnico

| Tema | Valor |
|---|---|
| Lenguajes | TypeScript (app, API, CLI, MCP) y Python 3 (motores) |
| Dependencias principales | Next.js 16, React 19, Tailwind 4, `better-sqlite3`, `@modelcontextprotocol/sdk`, HyperFrames, `whisper.cpp`, ffmpeg, exiftool, `yt-dlp`, OpenCV (YuNet), `jsonschema` (Python, aprobada por el dueño el 2026-12-08); solo desarrollo del CLI: `typescript` y `@types/node` (aprobadas el 2026-12-08) |
| Almacenamiento | SQLite `datos/maestria.db` + archivos en `datos/` |
| Pruebas | Vitest (TypeScript), pytest (motores), una prueba de punta a punta con datos reales |
| Sistema | macOS. Windows, fuera de la v1 (decisión del dueño) |
| Tipo | App web local con motores |
| Rendimiento | 5 versiones de un clip de 60 s en menos de 10 min (SC-004) |
| Restricciones | Una tarea pesada a la vez; sin servidor central; claves nunca en claro; un cliente sin perfil técnico lo instala (objetivo: hoy la instalación pide Terminal y Homebrew, `docs/INSTALAR.md`; pendiente) |
| Escala | Una marca, una persona, cientos de vídeos |

**Sin pendientes de aclarar**; los hechos no verificados están en `research.md` §2 y se comprueban en las fases indicadas. *A 2026-12-11: Whisper decidido (`small`, P8); «pasar al feed» queda manual (FR-034); las dudas de VoiceStudio, HeyGen y Windows ya no tocan la v1.*

## Control de la constitución

`.specify/memory/constitution.md` está vacía. Se aplican como reglas del proyecto las del prompt maestro: nada se da por terminado sin prueba, nada se inventa, sin claves en código, sin publicar en cuentas reales sin permiso. **Resultado: sin violaciones.**

## Estructura del proyecto

```text
Maestria Content/
├── app/                       # Next.js (interfaz + API local)
│   ├── src/app/               # pantallas y rutas /api
│   ├── src/lib/               # base de datos, cola, planificador, cifrado
│   ├── src/integraciones/     # zernio, scrapecreators, claude, codex (v1; codex opcional, imágenes de carruseles); elevenlabs, heygen (código guardado, fuera de la v1)
│   └── pruebas/
├── motores/                   # un programa Python por motor (contrato en contracts/motores.md)
│   ├── descargar/ transcribir/ recortar/ reelkit/ versiones/ limpiar/ huella/   carrusel/ objeto3d/   (voz/ avatar/: fuera de la v1)
│   └── comun/                 # lectura de entrada.json, escritura de resultado.json
├── cli/                       # mclips + servidor MCP stdio
├── migraciones/               # NNNN_nombre.sql (0001–0006)
├── mac/                       # instalar.sh, actualizar.sh, lanzar.sh, mover-datos.sh y sus .command
├── datos/                     # NO se versiona
├── docs/                      # planes, prompts de agentes, INDICE.md, ESTADO.md
├── pruebas/contratos/         # pruebas de contrato (pytest, raíz)
├── referencias/               # material de consulta, no se versiona (.gitignore)
└── specs/001-maestria-clips-v1/
```

## Fases (cada una termina solo si pasa su prueba)

| Fase | Contenido | Terminada cuando |
|---|---|---|
| F0 · Contratos | Migraciones, contrato de motores, API local con respuestas de ejemplo | Las pruebas de contrato pasan y las 3 áreas de trabajo pueden avanzar sin chocar |
| F1 · Cimientos y datos reales mínimos | Base, sesión local, cifrado de claves, cola, Logs; pruebas mínimas de Zernio (métricas, pasar al feed, listar posts), ScrapeCreators y almacén de claves; medir Whisper | Se registra una actividad y un error de verdad; las dudas de `research.md` §2 quedan resueltas o anotadas |
| F2 · Onboarding y Mi marca | Pantallas, conexiones (Claude, Zernio, ScrapeCreators; Codex opcional, para las imágenes de los carruseles, con la cuenta de pago de la persona), cuentas | Un cliente nuevo termina el onboarding en 15 min sin terminal |
| F3 · Competencia y guion | ScrapeCreators, transcripción, estructura, guion | 1 cuenta real → 1 guion |
| F4 · Editor y recortar largo (prioridad 1) | `recortar`, `reelkit`, estilos, 5 versiones, limpieza | Clip real editado y 5 versiones en menos de 10 min |
| F5 · Trial Reels | Zernio, vista previa, reglas (4 días, 10/día, 30-45 min), huella, métricas, ganadores | 1 Trial Reel en la cuenta de prueba con métricas leídas |
| F6 · CLI y MCP | `mclips`, MCP stdio, claves | Escenario 4 del quickstart (falta probar el registro con `claude mcp add`: se hace en F10) |
| F7 · Carruseles *(en la v1, FR-026/027; decisión del dueño del 2026-12-14; construida en 219cb03; plan en `docs/superpowers/plans/2026-12-14-carruseles-f7.md`)* | Motor `carrusel` unificado; imágenes con Codex (cuenta de pago de la persona; sin ella, `codex_sin_imagenes`) | Un carrusel real descargado |
| F8 · Voz, avatar, vídeo animado *(fuera de la v1, decisión del dueño)* | ElevenLabs, VoiceStudio, HeyGen (créditos al final y mínimos) | Una prueba mínima de cada uno |
| F9 · Windows *(fuera de la v1, decisión del dueño)* | Instalador y motores | Pasada completa en Windows |
| F10 · Instalación y actualización en Mac | `instalar.sh`, `actualizar.sh` (el botón «Actualizar», FR-005, está fuera de la v1: queda el script) | Instalación limpia en un Mac sin nada (prueba del dueño con un usuario nuevo de macOS) y registro del MCP con `claude mcp add` |
| F11 · Música de la marca *(en la v1, FR-044; decisión del dueño del 2026-12-14; en 12f4efc)* | Pistas subidas en Mi marca → Música; entra solo si se pide en el chat de la edición, al 20 % | Una edición real con una pista de la marca |

> La **pasada de punta a punta** (quickstart, escenario 1) es el primer hito real y cruza F1–F5 en su versión mínima. F8 y F9 quedaron fuera de la v1. F7 (carruseles) y F11 (música de la marca) están en la v1 (decisión del dueño del 14-dic).

## Plan de pruebas

- **Primero la prueba, después el código** en motores, clientes y reglas (4 días, 10 al día, P80, dHash).
- Clientes externos: respuestas grabadas; no gastan.
- Una prueba real por integración de la v1 (Claude, Zernio y ScrapeCreators), al final y con el gasto mínimo acordado.
- Prueba de cierre inesperado y de disco lleno.

## Riesgos y dudas abiertas

Los de `research.md` §2 y §5, más:

1. Si Zernio no entrega retención de Instagram, el criterio «retención» de FR-029 se ofrece como «no disponible». *Hecho en la app; falta confirmarlo con Zernio real (R3-11).*
2. ~~`reelkit` en Windows pide WSL2: se decide en F9.~~ *Cerrado: Windows fuera de la v1.*
3. ~~La carpeta `referencias/` pesa unos 366 MB y trae material de terceros: se decide qué hacer antes del primer commit.~~ *Cerrado: no se versiona (`.gitignore`).*
4. ~~El orden de FR-043 a FR-046 en `spec.md` quedó antes del 042 (cosmético).~~ *Cerrado: ya van en orden.*

## Qué va a la v2

Clippers y seis roles, servidor central, Windows, voz y avatar, TikTok/YouTube/Facebook, pagos, revisión, formación, pines estilo YouTube, claves MCP remotas por HTTP, aplicación de escritorio firmada, varias marcas. El modelo de datos ya trae `marca_id`, `persona_id`, ULID, fechas y borrado lógico para trasladarse sin reescribir.

## Trabajo en paralelo (Fase C)

Tres áreas con ramas y carpetas separadas: **(1)** app y pantallas, **(2)** motores, **(3)** integraciones + CLI + MCP + instalación. Primero se cierran los contratos de `contracts/`; solo el orquestador une ramas; una tarea pesada a la vez.
