# Contrato de integraciones externas

Cada servicio tiene un cliente propio en `app/src/integraciones/<servicio>/`, con pruebas contra respuestas grabadas (sin gastar) y una prueba mínima real al final. Una caída o un error de un servicio nunca debe tumbar la app: se registra en `error_app` y se muestra un mensaje en español.

| Servicio | Para qué | Endpoints usados | Estado | Fallo previsto |
|---|---|---|---|---|
| Zernio | Publicar y medir | `POST /v1/media/presign`, `PUT uploadUrl`, `POST /v1/posts`, `GET /v1/posts`, `GET /v1/analytics`, cuentas | Documentado; sin probar con cuenta real | Sin reintento automático (FR-028b); antes de reenviar se comprueba con `GET /v1/posts` |
| ScrapeCreators | Reels de la competencia y transcripción de Instagram | usuario→reels, post con `video_url`, transcripción v2 | Documentado; sin probar | Sin créditos: se detiene y avisa; tope mensual (FR-012) |
| Claude y Codex | Guion, estructura, texto | Sesión del propio usuario (`claude auth status`, `codex login status`) | Patrón ya existente en Carrusel Creator Pro | No conectado: bloquea la función con instrucciones |
| ElevenLabs | Voz | Texto a voz | Sin probar | Sin saldo: avisa |
| VoiceStudio | Voz local opcional | API local por su CLI o HTTP | **No verificado** (hay que leer su API) | Si no está instalado, la opción no aparece |
| HeyGen | Vídeo con avatar | Con cuenta del dueño, pruebas mínimas | **No verificado** | Apagado por defecto |
| `yt-dlp` | Descargar YouTube y otros sitios | Programa local | No instalado en este Mac | El instalador lo añade |
| Whisper (`whisper.cpp`) | Transcribir | Programa local | Presente en este Mac | Modelo ausente: lo descarga el instalador |

## Reglas comunes

1. Las claves viven cifradas en `conexion` y llegan al motor solo como variable de entorno durante la ejecución.
2. Toda llamada que gasta crédito se registra en `credito_gasto` antes de ejecutarse y avisa al llegar al 80 % del tope mensual.
3. Modo prueba: cada cliente admite respuestas grabadas (`MCLIPS_SIMULAR=1`) para las pruebas automáticas.
4. Sin internet (FR-045): las funciones de red se desactivan con un aviso; lo local sigue funcionando.
