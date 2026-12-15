# Modelo de datos local (SQLite)

Base: `datos/maestria.db`. Pensado para que la v2 lo traslade a un servidor central sin reescribirlo.

## Reglas generales

- **Identificadores**: ULID en texto (26 caracteres). Se generan en el equipo, nunca autoincrementales.
- **Marca y persona desde el día uno**: toda tabla de negocio lleva `marca_id` y `persona_id` (quien la creó). En la v1 hay una marca y una persona; en la v2 habrá varias.
- **Fechas**: texto ISO 8601 en UTC (`2026-12-08T21:42:10Z`). El mes de créditos (`credito_gasto.mes`) y las fechas que se enseñan en los mensajes van en la hora de America/Mazatlan (`lib/fechas.ts`, `ZONA_APP`).
- **Sincronizable**: toda tabla lleva `creado_en`, `actualizado_en` y `eliminado_en` (borrado lógico).
- **Migraciones**: archivos `datos/../migraciones/NNNN_nombre.sql`, solo añaden; una tabla `migracion` guarda las aplicadas.
- **Claves**: nunca en esta base en claro. Se guardan cifradas (AES-256-GCM) en la tabla `conexion`; la clave maestra vive en el llavero del sistema.
- **Logs y errores**: mismos campos que `actividades` y `errores_app` de `referencias/ventas-mcp-logs-marca` (con `marca_id` en lugar de `proyecto_id`).

## Tablas

| Tabla | Para qué | Campos clave |
|---|---|---|
| `persona` | Quien usa la app | `id`, `email` (único), `hash_contrasena`, `hash_recuperacion`, `idioma_interfaz` |
| `marca` | La marca única de la v1 | `id`, `nombre`, `logo_ruta`, `tono`, `cliente_ideal`, `oferta`, `competencia`, `idioma_textos` (`neutro`/`latino`/`es-ES`/`en`), `ubicacion_defecto_id`, `tope_creditos_mes` |
| `archivo_marca` | Archivos subidos a «Mi marca» | `marca_id`, `tipo` (`cliente_ideal`/`oferta`/`competencia`/`tono`), `ruta`, `nombre` (0007), `texto_extraido` |
| `conexion` | Servicios externos | `marca_id`, `servicio` (`claude`/`codex`/`zernio`/`scrapecreators`/`elevenlabs`/`heygen`/`voicestudio`/`pexels`/`blender`; los dos últimos desde la migración 0013), `estado`, `secreto_cifrado`, `comprobada_en` |
| `ubicacion` | Ciudad, estado, país, código y coordenadas | `id`, `marca_id` (admite vacío), `persona_id` (0018, admite vacío), `ciudad`, `estado`, `pais`, `codigo`, `latitud`, `longitud` |
| `cuenta_social` | Cuentas de la marca | `marca_id`, `red` (`instagram`/`tiktok`/`youtube`/`facebook`), `usuario`, `zernio_cuenta_id`, `ubicacion_id`, `estado` |
| `cuenta_competencia` | Cuentas a espiar | `marca_id`, `red`, `usuario`, `media_vistas` |
| `video_competencia` | Vídeo de la competencia | `cuenta_competencia_id`, `url`, `vistas`, `veces_sobre_media`, `duracion_s`, `transcripcion`, `creditos_gastados` |
| `estructura` | Gancho, desarrollo, prueba y CTA | `marca_id`, `video_competencia_id`, `nombre`, `pasos_json` |
| `guion` | Guion escrito | `marca_id`, `estructura_id`, `tema`, `texto`, `version` |
| `bruto` | Vídeo de origen | `marca_id`, `origen` (`archivo`/`youtube`/`url`/`grabacion`), `ruta`, `url`, `nombre` (0006), `duracion_s`, `bytes`, `transcripcion_ruta`, `guion_id` (0019, admite vacío) |
| `clip` | Tramo vertical de un bruto | `bruto_id`, `inicio_s`, `fin_s`, `puntuacion`, `ruta` |
| `estilo` | Estilo de edición | `nombre`, `carpeta`, `motor`, `estado` (`validado`/`roto`/`borrador`), `validado_en` |
| `version` | Una de las 5 variantes | `clip_id`, `estilo_id`, `formato` (`base`/`vertical_completo`/`franjas_titulo`/`titulo_subrayado`/`titulo_desaparece`; `base` desde la migración 0003, aprobada el 2026-12-09), `gancho`, `descripcion`, `huella_dhash`, `ruta`, `limpio` |
| `carrusel` | Carrusel | `marca_id`, `origen` (`instagram`/`guion`), `guion_id`, `ficha_ruta`, `estado`, `zip_ruta`; desde la 0016: `nombre` (c_… del kit), `titulo`, `enlace_origen`, `slides`, `cta`, `fondo`, `fase` (`ficha`/`generando`/`revision`/`elegir`/`cerrado`/`fallido`), `descripcion`, `variaciones_json`, `trabajo_id` |
| `marca_carrusel` | Kit de marca del carrusel (0016) | `id`, `marca_id` (único entre los no borrados), `persona_id`, `handle`, `azul`, `angulo`, `ropa`, `tope_imagenes_dia`, `fotos_json`, `estilos_json` |
| `publicacion` | Versión enviada | `version_id` o `carrusel_id`, `cuenta_social_id`, `tipo` (`trial`/`normal`), `zernio_post_id`, `estado` (`pendiente`/`publicada`/`fallida`), `publicada_en` (hora real de Instagram si Zernio la da), `retirada_en` (0010; cuándo detectó Zernio que el Reel ya no está en la plataforma; el estado sigue `publicada`), `texto` (0011; el texto enviado a Zernio, también al reintentar; vacío en las de antes), `error_id` |
| `metrica` | Lectura horaria | `publicacion_id`, `leida_en`, `vistas`, `likes`, `comentarios`, `compartidos`, `guardados`, `retencion` (puede ser nula) |
| `ganador` | Vídeo ganador | `huella_dhash`, `motivo` (`p80`/`manual`), `marcado_en`, `pegando` |
| `trabajo` | Cola de tareas | `tipo`, `pesado` (0/1), `estado` (`en_cola`/`en_curso`/`hecho`/`fallido`), `entrada_json`, `progreso`, `resultado_json` |
| `actividad` | Logs | `marca_id`, `persona_id`, `quien` (`persona`/`claude_mcp`/`claude_cli`/`sistema`), `tipo`, `donde`, `resultado`, `nota`, `creado_en` |
| `error_app` | Errores | `marca_id`, `sitio`, `texto`, `codigo` (0009; para enseñarlo en el idioma de la interfaz), `veces`, `primero_en`, `ultimo_en`, `arreglado_en`, `arreglado_por`; único por (`marca_id`, `sitio`, `texto`) |
| `clave_cli` | Clave local del CLI y MCP | `persona_id`, `huella` (SHA-256), `nombre`, `anulada_en`, `ultimo_uso` |
| `sesion` | Sesión abierta en la app (0008) | `persona_id`, `huella` (SHA-256 del token), `caduca_en` |
| `credito_gasto` | Gasto de créditos | `servicio`, `creditos`, `mes`, `referencia` |
| `edicion` | Una edición con nombre de un clip (0012; Versiones v2) | `clip_origen_id` (el clip recortado), `padre_id` (edición de la que sale; NULL = primera), `numero` (1, 2, 3… por `clip_origen_id`; único con él), `estilo_id`, `carpeta` (`ediciones/<id>`), `cambios_json`, `pedido` (≤ 500), `origen` (`estilo`/`chat`/`cambio_directo`), `trabajo_id`, `clip_id` (el clip editado que sale; NULL hasta que termina), `estado` (`en_cola`/`en_curso`/`hecha`/`fallida`), `calidad_json` |
| `chat_mensaje` | Un mensaje del chat de edición (0012) | `clip_origen_id`, `edicion_base_id`, `edicion_nueva_id` (NULL si no hubo cambio), `rol` (`persona`/`claude`), `texto` (≤ 500 la persona, ≤ 600 Claude), `resultado` (`cambio`/`no_se_puede`/`invalido`/`error`), `no_se_puede_json` |
| `pista_musica` | Una pista de música de la marca (0014; diseño 2026-12-14 parte B) | `nombre` (el del archivo sin extensión, ≤ 80), `ruta` (relativa a datos: `marca/musica/<id>.<ext>`, MP3/M4A/WAV), `duracion_s` (5 s–15 min, con ffprobe); índice `pista_musica_marca` |

## Relaciones principales

`marca` 1—N `cuenta_social`, `cuenta_competencia`, `guion`, `bruto`, `carrusel` · `cuenta_competencia` 1—N `video_competencia` 1—N `estructura` · `estructura` 1—N `guion` · `bruto` 1—N `clip` 1—N `version` · `version` 1—N `publicacion` 1—N `metrica` · `version.huella_dhash` agrupa publicaciones del mismo vídeo y alimenta `ganador`. · `clip` 1—N `edicion` (por `clip_origen_id`) · `edicion` 1—N `edicion` (por `padre_id`) · `edicion` 1—1 `clip` editado (por `clip_id`) · `edicion` 1—N `chat_mensaje`.

## Estados importantes

- `publicacion`: `pendiente` → `publicada` o `fallida`. Una `fallida` nunca se reintenta sola (FR-028b): el botón comprueba antes que no exista ya en Zernio.
- `estilo`: `borrador` → `validado` (prueba de 5 s superada) o `roto` (no aparece en el menú).
- `trabajo`: `en_cola` → `en_curso` → `hecho`/`fallido`; al abrir la app, los `en_curso` quedan `fallido` con el motivo «cierre inesperado».
- `edicion`: `en_cola` → `en_curso` → `hecha` o `fallida` (hoy pasa de `en_cola` a `hecha`/`fallida`; al leer, el estado real sale del trabajo). Deshacer = volver a la edición padre; nunca se borra nada.

## Reglas de validación (de la especificación)

- No existe `publicacion` de un mismo `huella_dhash` en una misma `cuenta_social` con menos de 4 días de diferencia (FR-031).
- No más de 10 `publicacion` de tipo `trial` por cuenta y día; separación de 30 a 45 min entre subidas.
- `ganador`: top 20 % de vistas (P80) con al menos 48 h de vida, o `motivo = manual`.
- `credito_gasto` acumulado del mes ≥ 80 % de `marca.tope_creditos_mes` dispara aviso; al llegar al 100 %, confirmación extra.

## Cambios hechos en la F0 (revisión del 2026-12-08)

- Las restricciones de unicidad son **índices parciales** (`WHERE eliminado_en IS NULL`): así un borrado lógico no impide volver a crear la misma cuenta, el mismo error o el mismo email.
- La migración **no se anota a sí misma** en `migracion`: lo hace el ejecutor de migraciones. Cada conexión debe activar `PRAGMA foreign_keys = ON`.
- Valores de estado que este documento no fijaba y la migración sí (proponerlos de nuevo si no encajan): `conexion.estado` (`sin_configurar`, `configurada`, `probada`, `error`), `cuenta_social.estado` (`activa`, `pausada`, `desconectada`), `carrusel.estado` (`borrador`, `listo`, `fallido`).
- `clave_cli` lleva también `marca_id`.
- **Aún sin hacer cumplir en la base** (lo harán la app y sus pruebas): 4 días entre repeticiones, máximo 10 Trial Reels al día, 30-45 min entre subidas y aviso al 80 % del tope de créditos.
- `clave_cli.rol` (migración 0002, por defecto `super_admin`): en la v1 todas las claves son super_admin; los roles limitados son de la v2.
- **Migración 0005** (regla 43 de api-local.md, informe 17 punto 7):
  - Índices `idx_metrica_marca_publicacion` en `metrica(marca_id, publicacion_id, leida_en)` e `idx_publicacion_cuenta_estado` en `publicacion(cuenta_social_id, estado)`. `trabajo(estado)` ya lo sirve `idx_trabajo_estado` de la 0001, que es `(estado, pesado)` y empieza por `estado`; no se duplica.
  - `ubicacion.marca_id` (referencia a `marca`, admite vacío): las filas que ya existían quedan con la única marca (la primera no borrada) y `POST /api/ubicaciones` la rellena con la marca de la sesión.
  - `archivo_marca.tipo` admite `tono` (FR-007: el tono se puede subir como archivo y su texto entra en el contexto de Claude como el de los demás). La tabla se reconstruye copiando todas sus filas; ninguna tabla apunta a ella.
  - `POST /api/marca/archivos` rechaza archivos de más de 50 MB (413 `archivo_demasiado_grande`, con `mensaje_en`); no es una restricción de la base.

## Migración 0012 (Versiones v2, 2026-12-13)

- Crea `edicion` y `chat_mensaje` con los índices `edicion_numero` (único: `clip_origen_id`, `numero`), `edicion_clip` (`clip_id`), `chat_mensaje_clip` (`clip_origen_id`, `creado_en`) y `chat_mensaje_dia` (`marca_id`, `rol`, `creado_en`).
- Relleno: una edición `origen='estilo'` por cada trabajo `reelkit` no borrado en `hecho` o `fallido` con `dominio.clip_id` (no las validaciones de estilo ni lo que está en cola). `clip_origen_id` sube por la cadena de ediciones hasta el clip recortado; `numero` por `creado_en`; id y `carpeta` desde «ediciones/» de `entradas.spec`; `estado` `hecha` (con `clip_id` = `resultado.datos.clip_id`) o `fallida`; `estilo_id` y `clip_id` a NULL si no existen; marca, persona y fechas del trabajo.
- Para deshacerla: `DROP TABLE chat_mensaje; DROP TABLE edicion;`.

## Migración 0018 (FR-040, 2026-12-14)

- `ubicacion.persona_id` (referencia a `persona`, admite vacío): era la única tabla de negocio sin él. Las filas que ya
  existían quedan con la única persona de la v1 (la primera no borrada); sin ninguna, vacías. `POST /api/ubicaciones`
  la rellena con la persona de la sesión. Diseño: `docs/superpowers/specs/2026-12-14-fr040-fr016-design.md` §1.

## Migración 0019 (FR-016, 2026-12-14)

- `bruto.guion_id` (referencia a `guion`, admite vacío): el guion del que salió el bruto. Lo ya subido queda vacío.
  `POST /api/brutos` lo acepta opcional (regla 57 de api-local.md). Diseño: el mismo, §2.
