# Contrato del central (Supabase) · v2, oleada 1

Comprobado contra el Supabase local con `central/pruebas/` (66 pruebas en verde el 15-dic).
Fuente: «Contrato del central» de `docs/superpowers/plans/2026-12-15-v2-oleada1-central.md`. Los **desvíos** van
marcados y explicados al final. Tipos de TypeScript: `app/src/lib/central/tipos-db.ts` (generado con
`bash central/scripts/tipos.sh`; `--comprobar` sale con 1 si no está al día).

## Local

- `cd central && supabase start`. API `http://127.0.0.1:54321`, Studio `54323`, buzón `54324`.
- **Base de datos en `54332`** (no en `54322`: en este Mac lo ocupa otra herramienta).
- Claves: `supabase status -o env` (`ANON_KEY`, `SERVICE_ROLE_KEY`). Configuración en `central/supabase/config.jsonc`
  (la CLI 3.6 crea `config.jsonc`, no `config.toml`).

## Tablas (esquema `public`)

Todas: `id text primary key` (ULID; en `persona`, el `uuid` de `auth.users`), `creado_en timestamptz default now()`,
`eliminado_en timestamptz null`. Las tablas con `id` generable tienen `default nuevo_ulid()`; `publicacion`, `metrica`
y `evento_clip` exigen el id (mismo ULID que en local).

| Tabla | Columnas propias |
|---|---|
| `persona` | `id uuid references auth.users`, `email text` (único sin mayúsculas), `nombre text`, `carpeta_drive text null`, `estado text check in ('pendiente','activa','bloqueada')`, `es_superadmin bool default false` |
| `cliente` | `nombre text`, `logo_url text null`, `datos_marca jsonb default '{}'` |
| `membresia` | `persona_id uuid`, `cliente_id text`, `rol text` (5 roles sin superadmin), `responsable_id uuid null`, `en_prueba bool default true`; único `(persona_id, cliente_id)` |
| `ajuste_global` | fila única `id='global'`: `tarifa_por_mil numeric default 1`, `umbral_pegando int default 10000`, `meta_clips_dia int default 5`, `meta_trials_dia int default 10`, `ubicacion_modo text default 'por_cuenta'`, `trials_cuentan_pago bool default true` |
| `cuenta_social` | `cliente_id`, `red text check in ('instagram','tiktok','youtube','facebook')`, `usuario text`, `clipper_id uuid null`, `compartida bool default false`, `ubicacion jsonb null`, `zernio_cuenta_id text null` |
| `publicacion` | `cliente_id`, `cuenta_social_id`, `persona_id uuid`, `version_id text`, `huella_dhash text`, `tipo text check in ('trial','feed','carrusel','fijado')`, `estado text`, `zernio_post_id text null`, `publicada_en timestamptz null` |
| `metrica` | `publicacion_id`, `leida_en timestamptz`, `vistas int`, `likes int`, `comentarios int`, `compartidos int` (los cuatro `default 0`), `guardados int null`, `retencion numeric null` |
| `evento_clip` | `cliente_id`, `persona_id uuid`, `clip_id text`, `tipo text check in ('editado','subido')`, `ocurrido_en timestamptz default now()` |
| `bruto_enlace` | `cliente_id`, `persona_id uuid`, `url text`, `titulo text null` |
| `encargo` | `cliente_id`, `pedido_por uuid`, `ejecuta uuid`, `tipo text check in ('publicar','crear_versiones')`, `datos jsonb default '{}'`, `estado text default 'pendiente' check in ('pendiente','en_curso','hecho','fallido')`, `resultado jsonb null`, `actualizado_en timestamptz` (se pone al día solo en cada cambio) |
| `solicitud_acceso` | `email text`, `nombre text`, `estado text check in ('pendiente','aprobada','rechazada')`, **`cliente_id text null`, `rol text null`, `responsable_id uuid null`** (desvío 2) |
| `actividad` | `cliente_id null`, `persona_id uuid null`, `rol text null`, `quien text`, `clave_nombre text null`, `tipo text`, `donde text`, `resultado text`, `detalle jsonb null` |
| `error_app` | `cliente_id null`, `persona_id uuid null`, `sitio text`, `texto text`, `codigo text null`, `arreglado_en timestamptz null` |
| `conexion_zernio` | `persona_id uuid` único, `secreto_id uuid` (id en `vault.secrets`, nombre `zernio:<persona>`), `actualizado_en` |

## Funciones (`security definer`, `search_path = public`)

| Función | Quién | Qué hace |
|---|---|---|
| `es_superadmin() → bool` | todos | La persona que llama es superadmin **y está activa**. |
| `rol_en(cliente text) → text` | todos | `'superadmin'` si `es_superadmin()`; si no, el rol de su membresía; `null` sin membresía o si la persona no está `activa`. |
| `invitar(email, cliente, rol) → void` | authenticated | Quién invita a quién (abajo). Si el email ya tiene persona: crea o reactiva la membresía y deja la persona `activa`. Si no: fila `solicitud_acceso` `aprobada` con `cliente_id`/`rol`, que se convierte en membresía al registrarse (disparador de `auth.users`). |
| `aprobar_solicitud(solicitud, cliente, rol) → void` | authenticated | Mismas reglas. Solo `pendiente` (si no, `22023`; si no existe, `P0002`). La pasa a `aprobada`; si la persona ya existe, crea la membresía. |
| `guardar_clave_zernio(clave) → void` | authenticated | Guarda o rota en Vault la clave de quien llama; un secreto por persona. Sin sesión o clave vacía: error. |
| `leer_clave_zernio(persona uuid) → text` | **solo `service_role`** (desvío 3) | Devuelve la clave en claro para la función de métricas de F5. |
| `tomar_encargos() → setof encargo` | authenticated | Marca `en_curso` y devuelve los `pendiente` con `ejecuta = auth.uid()`; `for update skip locked`, así que nunca se dan dos veces. |
| `nuevo_ulid() → text` | todos | ULID de 26 caracteres (default de los `id`). |

Quién invita a quién (plan §5): superadmin → los 5 roles; admin → director, admin_clippers, clipper, usuario;
director y admin_clippers → solo clipper; resto o cliente ajeno → `42501`. `superadmin` no es rol de membresía:
→ `22023`. Si un admin_clippers invita o aprueba a un clipper, queda como su `responsable_id`.

Registro: al crear un usuario en Auth nace su `persona` `pendiente`; si tiene invitaciones o solicitudes aprobadas,
recibe sus membresías y pasa a `activa`.

## RLS (fuente de verdad: `central/pruebas/rls-roles.test.ts` y `funciones.test.ts`)

`anon` no lee ninguna tabla; solo inserta en `solicitud_acceso` (`id`, `email`, `nombre`; siempre `pendiente`).

| Tabla | Leer | Escribir |
|---|---|---|
| `persona` | la propia; superadmin todas; admin/director/admin_clippers las de sus clientes | cada uno la suya, solo `nombre` y `carpeta_drive` |
| `cliente` | con membresía o superadmin | crear: superadmin; editar: superadmin o admin de ese cliente; borrar: nadie |
| `membresia` | la propia; superadmin/admin/director/admin_clippers de ese cliente | solo vía `invitar`/`aprobar_solicitud` |
| `cuenta_social` | miembros del cliente; el clipper solo las suyas y las `compartida` | superadmin, admin, director, admin_clippers; clipper solo con `clipper_id = auth.uid()` |
| `publicacion`, `evento_clip` | miembros del cliente (usuario incluido); el clipper solo las suyas | insertar y actualizar (upsert): `persona_id = auth.uid()` y rol ≠ usuario |
| `metrica` | como su `publicacion` | el dueño de la publicación (rol ≠ usuario) y `service_role` |
| `bruto_enlace` | miembros del cliente | `persona_id = auth.uid()` y rol ≠ usuario |
| `encargo` | `pedido_por` o `ejecuta` = yo; superadmin/admin del cliente | insertar `pendiente` con `pedido_por = auth.uid()`: superadmin, admin, director para cualquiera; clipper solo con `ejecuta = auth.uid()`. Actualizar: solo `ejecuta`, y solo `estado`, `resultado`, `actualizado_en` |
| `solicitud_acceso` | superadmin y quien es admin/director/admin_clippers en algún cliente | solo vía funciones (y el alta `pendiente` de arriba) |
| `actividad`, `error_app` | superadmin todo; admin sus clientes; **cada persona lo suyo** (desvío 1) | insertar: `persona_id = auth.uid()`. `error_app.arreglado_en`: superadmin o admin |
| `ajuste_global` | todos los autenticados | superadmin (solo update) |
| `conexion_zernio` | nadie (sin permisos para `authenticated`) | solo vía `guardar_clave_zernio` |

Subir dos veces lo mismo (Review Focus 4): `publicacion`, `evento_clip` y `metrica` con `upsert` por `id`;
`actividad` y `error_app` con `upsert(fila, { ignoreDuplicates: true })`. Probado: nunca duplica.

## Semilla local (`central/supabase/seed.sql`)

Contraseña de todas: `prueba-1234`. uuid fijos `00000000-0000-4000-a000-00000000000N`:

| N | Email | Papel |
|---|---|---|
| 1 | `fernando@prueba.local` | superadmin |
| 2 | `luis@prueba.local` | admin de Hugo |
| 3 | `navarro@prueba.local` | director de Hugo |
| 4 | `coord@prueba.local` | admin_clippers de Hugo |
| 5 | `mateo@prueba.local` | clipper de Hugo, en prueba, responsable coord |
| 6 | `lucia@prueba.local` | clipper de Hugo, con check |
| 7 | `ana@prueba.local` | clipper de Fernando |
| 8 | `hugo@prueba.local` | usuario de Hugo |

Clientes: `01JCLIENTEHUGO0000000000000` (Hugo · Digital Guidance) y `01JCLIENTECRIS0000000000000` (Fernando Ortiz).
También 4 cuentas (`01JCUENTAHUGOMATEO0000000`, `01JCUENTAHUGOLUCIA0000000`, `01JCUENTAHUGOOFICIAL00000` compartida,
`01JCUENTACRISANA00000000`), 3 publicaciones y 2 filas de actividad.

## Desvíos del plan

1. **`actividad` y `error_app`: cada persona lee lo suyo.** PostgREST hace el `upsert` con `RETURNING` y Postgres
   exige entonces que la fila insertada se pueda leer; sin esto, el reintento de la bandeja de B4 daba `42501`.
2. **`solicitud_acceso` lleva `cliente_id`, `rol` y `responsable_id`.** Hacen falta para que una invitación a un email
   sin cuenta (o una solicitud aprobada antes de registrarse) se convierta en membresía al registrarse.
3. **`leer_clave_zernio(persona)` nueva**, solo `service_role`. Vault no está expuesto por la API, y la función de
   métricas de F5 necesita leer la clave sin pasar por SQL directo.
4. **`config.jsonc` en vez de `config.toml`** y **base en el puerto `54332`** (ver «Local»).
