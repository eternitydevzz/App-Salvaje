# Investigación (Fase 0): Maestria Clips v1

Fecha: 2026-12-08. Todo lo de esta página lleva su fuente. Lo que no he comprobado está marcado como **NO VERIFICADO**.

## 1. Hechos comprobados

| Hecho | Fuente |
|---|---|
| Zernio publica Trial Reels con `platformSpecificData.trialParams.graduationStrategy` = `"MANUAL"` o `"SS_PERFORMANCE"`; solo se ven a no seguidores | Documentación de Zernio (`docs_search`, 8 dic 2026) |
| Zernio sube media con `POST /v1/media/presign`, `PUT` a `uploadUrl` y `publicUrl` en `mediaItems`; archivos de hasta 5 GB; la subida dura 7 días en almacenamiento temporal | Documentación de Zernio |
| Zernio da analíticas con `GET /v1/analytics?platform=…&fromDate=…&toDate=…`. Para TikTok devuelve curva de retención y tiempo de visionado en conexiones Business | Documentación de Zernio |
| ScrapeCreators: reels de un usuario de Instagram, post/reel con `video_url`, y transcripción v2 de Instagram: 1 crédito hasta 2 min; 10 créditos por minuto en modo de pago | docs.scrapecreators.com |
| Instagram por API: 100 publicaciones por 24 h; MP4/MOV, H264/HEVC + AAC, 3 s a 15 min, máx. 300 MB, 9:16; métricas con hasta 48 h de retraso | `referencias/maestrials/PLAN.md` §1 |
| Reglas medidas: 4 días entre repeticiones; máx. 10 Trial Reels al día; 30-45 min entre subidas; P80 con 48 h de vida; huella dHash de los segundos 3 y 8 | `referencias/maestrials/PLAN.md` §1, §3c, Fase 2 |
| En este Mac hay Node 22.23.5, Python 3.14.8, ffmpeg 9.0.2, `whisper-cli` y `exiftool`; **no** hay `yt-dlp` | Comandos ejecutados el 8 dic 2026 |
| `node:sqlite` funciona en Node 22 pero avisa de que es experimental | Prueba en este Mac |
| Versiones actuales en npm: `next` 16.5.1, `hyperframes` 0.10.25, `@modelcontextprotocol/sdk` 1.32.2, `better-sqlite3` 13.2.0 | `npm view`, 8 dic 2026 |
| `reelkit` fija `hyperframes@0.10.10` y está probado solo en macOS; en Windows pide WSL2 | `referencias/reelkit/reelkit/INSTALL.md` |
| Carrusel Creator Pro es Next.js 16.3.7 + React 19.2.8, con dos motores distintos (zsh+Swift en Mac, Python en Windows) y sin base de datos (carpetas y archivos) | `referencias/carrusel-creator-pro/app/package.json`, `docs/plan-fusion.md` |
| VoiceStudio es AGPL-3.0, trae CLI, API local y MCP, y vende una licencia comercial | README de `debpalash/VoiceStudio` |

## 2. Lo que NO he comprobado (y cómo se resolverá)

| Tema | Riesgo | Cómo se resuelve |
|---|---|---|
| Qué métricas de Instagram devuelve Zernio (retención, guardados, alcance) | La retención puede no existir en Instagram | Prueba mínima en la Fase 1; si falta, la pantalla muestra «no disponible» |
| Si Zernio permite pasar un Trial Reel al feed por API | El «pasar al feed a mano» podría tener que hacerse en Instagram | Preguntar a la documentación de Zernio en la Fase 1; si no hay API, el botón abre Instagram con instrucciones |
| Cómo listar publicaciones de Zernio para comprobar duplicados antes de reintentar | Reintento que duplique | Prueba en la Fase 1 con `GET /v1/posts` |
| ScrapeCreators descarga vídeo de «cualquier sitio» | Solo he visto `video_url` en el post de Instagram | YouTube y otros sitios se bajan con `yt-dlp`; ScrapeCreators solo para Instagram, TikTok y Facebook |
| Almacén seguro de claves en Mac y en Windows | Cada sistema es distinto | Prueba en la Fase 1 (Mac) y en la Fase 9 (Windows) |
| `better-sqlite3` en Windows sin compilar | Instalación que falle | Prueba en la Fase 9; plan B: `node:sqlite` |
| HeyGen con cuenta real (v3) y API local de VoiceStudio | Nunca probados | Pruebas mínimas al final, con el límite de créditos acordado |
| Modelo de Whisper adecuado en equipos modestos | Lento o pesado | Medir `ggml-large-v3-turbo` frente a uno más pequeño en la Fase 1 |

## 3. Decisiones

### 3.1 Forma de la app: tres opciones

| | A · Next.js + motores Python + SQLite | B · Python (FastAPI) + interfaz estática + SQLite | C · App de escritorio (Electron/Tauri) |
|---|---|---|---|
| Qué gana | Reutiliza la base de Carrusel Creator Pro (interfaz, conexión de Claude y Codex, lanzadores) y el MCP del patrón de Ventas | Un solo lenguaje para motores y servidor; sin módulos nativos de Node | Ventana propia, instalador `.dmg`/`.exe`, actualización automática |
| Qué pierde | Dos lenguajes (TypeScript y Python); `better-sqlite3` es un módulo nativo | Hay que reescribir la interfaz y las rutas de Carrusel Creator Pro | Firmar la app en los dos sistemas, más peso, más trabajo |
| Encaje con tus decisiones | Alto: «base = Carrusel Creator Pro» | Medio | Descartada por ti para la v1 |

**Elegida: A.** Un servidor local en `127.0.0.1` que se abre en el navegador, con un lanzador. Es la ruta más corta y la que ya conoce el equipo.

### 3.2 Decisiones técnicas

| Tema | Decisión | Por qué | Alternativa descartada |
|---|---|---|---|
| Interfaz y API local | Next.js 16 (App Router) con TypeScript y Tailwind 4, versión fijada (16.3.7 al arrancar; subir a 16.5.x solo si pasa las pruebas) | Es lo que ya usa Carrusel Creator Pro | Vite aparte: duplica trabajo |
| Base de datos | SQLite en `datos/maestria.db` con `better-sqlite3` y migraciones numeradas | Un archivo, sin servidor, el SQL se parece al de Supabase | `node:sqlite` (experimental); carpetas sueltas como Carrusel Creator Pro (sin consultas ni integridad) |
| Identificadores | ULID de texto con `marca_id` y `persona_id` en toda tabla | Ordenables, se pueden generar sin servidor y la v2 los traslada tal cual | Autoincrementales: chocan al unir datos |
| Motores de vídeo e imagen | Programas Python con contrato único `entrada.json` → `salida/` + `resultado.json` | Los motores de referencia ya son Python; se pueden probar solos | Todo en Node: obliga a reescribir |
| Cola de tareas | Tabla `trabajo` en SQLite y un único ejecutor para tareas pesadas | Cumple «una pesada cada vez» (FR-041) y sobrevive a un cierre | Redis o similar: innecesario en local |
| Transcripción | `whisper.cpp` en local, modelo medido en Fase 1 | Decisión tuya; ya funciona en `crear-videos-pro` | ElevenLabs Scribe (descartado por ti) |
| Edición de vídeo | HyperFrames, fijado a una versión probada (0.10.10 en reelkit; 0.10.25 es la última) | Decisión tuya: solo HyperFrames | Remotion: a la v2 |
| Estilo de la pasada | `reelkit` (motor propio `reelkit.py` + `engine/`) integrado como un motor más | Es tu estilo | Estilo Maestria de `crear-videos-pro` |
| Recortar largo | `worker/video/reframe.py` + puntuación de `lib/clips/score.ts` de Content-Dashboard-2, desacoplados de Postgres y de sus rutas | Es lo que ya hace el trabajo | Escribirlo de cero |
| Descarga de vídeo | `yt-dlp` para YouTube y otros sitios; ScrapeCreators solo para sus redes | No he verificado que ScrapeCreators descargue de cualquier sitio | Solo ScrapeCreators |
| Publicación y métricas | Cliente propio de Zernio (`/v1/media/presign`, `/v1/posts`, `/v1/analytics`) | Decisión tuya; no hay código de Zernio para publicar en el zip | Instagram directo (descartado) |
| Medición | Planificador dentro del servidor, cada hora con la app abierta; al abrir, recupera lo que falte | Decisión tuya | Nube gratuita (descartada) |
| Claves | Cifradas con AES-256-GCM; la clave maestra va en el llavero del sistema | Nunca en texto plano ni en el código | Archivo `.env` en claro |
| CLI y MCP | `mclips` en TypeScript, MCP por stdio con `@modelcontextprotocol/sdk`; ambos hablan con la API local | El patrón de Ventas, adaptando HTTP a stdio | MCP por HTTP: es de la v2 |
| Voz | ElevenLabs principal; VoiceStudio como programa aparte, opcional, por su API local | AGPL-3.0: no se empaqueta | Embeber VoiceStudio |
| Instalación Mac | Script `mac/instalar.sh` + lanzador, como Carrusel Creator Pro; instala ffmpeg, Python, Node, whisper.cpp, yt-dlp y exiftool con Homebrew | Ya probado en Mac | Instalador `.dmg` firmado: a la v2 |
| Actualización | `mac/actualizar.sh` y botón «Actualizar» que conserva `datos/` | FR-005 | Auto-actualización firmada: v2 |
| Windows | Fase 9, tras Mac; reelkit pide WSL2 y eso se decide entonces | Tu orden: Mac primero | Hacerlo ya |

## 4. Piezas de referencia: qué se toma y qué no

| Pieza | Se reutiliza | Hay que adaptar |
|---|---|---|
| `referencias/carrusel-creator-pro/` | `app/`, `motor/` (prompts, reglas, `ficha.py`, `bajar.py`), `mac/` y conexión de Claude y Codex (`api/claude/route.ts`) | Pasar de carpetas a SQLite; unificar los dos motores (zsh y Python) en uno |
| `referencias/maestrials/` | `fase2/ganadores.py` (P80 y dHash), `fase3/variar.py`, reglas medidas | Quitar Vercel, Supabase y Meta directo; quitar el ID de cuenta de `automatico/cuenta.py` |
| `referencias/content-dashboard-2/` | `lib/clips/score.ts`, `worker/video/reframe.py`, `reel_copy.py`, `style.py`, `lib/heygen/` | Quitar `psycopg`, `comunes.runner`, `@/lib/ai/...`; HeyGen está apagado y sin probar |
| `referencias/crear-videos-pro/` | Skills `variaciones-video`, `adaptar-para-subir`, `crear-estilo-videos` | Su `stock/` trae logos y fuentes de terceros: se revisa antes del primer commit |
| `referencias/reelkit/` | `reelkit.py`, `engine/`, `skill/` | Integrarlo como motor con el contrato común; la música de la marca entra solo si se pide en el chat de la edición (FR-044); decidir el montaje en Windows |
| `referencias/ventas-mcp-logs-marca/` | Tablas `errores_app` (contador, `arreglado_en`), `actividades`, `claves_mcp`; vista previa + confirmación; límite de peticiones | De Postgres a SQLite; de HTTP a stdio |
| `referencias/trial-reels-autopilot/` | Idea del panel y de `comprobar.py` | Publica con Meta directo y GitHub Actions: no encaja |

## 5. Riesgos que el plan debe vigilar

1. Las capturas de páginas oficiales de reelkit dependen de webs externas y de la búsqueda de Claude: es la parte más frágil del Editor (FR-043).
2. `crear-videos-pro/stock/` y `estilos/creadores/` traen material con derechos de terceros: no se confirma ningún commit hasta limpiarlo.
3. Que Zernio no devuelva retención de Instagram dejaría incompleto el criterio «retención» de FR-029.
4. Las tareas de vídeo tardan: el objetivo es menos de 10 min por 5 versiones de un clip de 60 s (SC-004) y no está medido todavía.
5. Un cliente sin perfil técnico debe instalar ffmpeg, Python, Node y Whisper: el instalador es una pieza crítica.
