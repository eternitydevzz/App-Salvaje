// MCP remoto de Maestria Clips (V2-FR-051): JSON-RPC por HTTP (transporte «Streamable HTTP» de MCP, sin sesión y
// siempre con respuesta JSON). Lo usan Claude Code («claude mcp add --transport http …») y `mclips` con login de central.
// - Authorization: Bearer mc_live_… → usar_clave_mcp: desconocida, revocada o caducada → 401; más de 60 por minuto → 429.
// - Cada herramienta actúa como la persona de la clave con el MENOR de los permisos de la clave y de su rol de ahora en
//   ese cliente (permisos.ts; Review Focus 5). El alcance de lo que lee lo pone aquí el rol, como la RLS.
// - Lo que cambia algo (publicar, crear versiones) devuelve una vista previa y solo se hace con `confirmar: true`; se
//   hace como `encargo` pendiente que ejecuta la app del clipper dueño (V2-FR-052).
// - Cada uso queda en `actividad` con quien = claude_mcp (o claude_cli) y el nombre de la clave.
// El almacén se inyecta: en pruebas uno en memoria; servida, almacen.ts (PostgREST con la clave de servicio).
import { type PermisoClave, permitido, type Rol } from "./permisos.ts";

export interface ClaveUsada {
  id: string;
  persona_id: string;
  nombre: string;
  permisos: string[];
  estado: "activa" | "revocada" | "caducada";
  usos_minuto: number;
}

export interface Actividad {
  cliente_id: string | null;
  persona_id: string;
  rol: string | null;
  quien: "claude_mcp" | "claude_cli";
  clave_nombre: string;
  tipo: string;
  donde: "mcp";
  resultado: string;
  detalle: Record<string, unknown> | null;
}

export interface EncargoNuevo {
  cliente_id: string;
  pedido_por: string;
  ejecuta: string;
  tipo: "publicar" | "crear_versiones";
  datos: Record<string, unknown>;
}

export interface FilaMetrica {
  publicacion_id: string;
  tipo: string;
  persona_id: string;
  cuenta_social_id: string;
  publicada_en: string | null;
  leida_en: string | null;
  vistas: number;
  likes: number;
  comentarios: number;
  compartidos: number;
}

export interface Cuenta {
  id: string;
  cliente_id: string;
  red: string;
  usuario: string;
  clipper_id: string | null;
  compartida: boolean;
}

export interface Almacen {
  usarClave(clave: string): Promise<ClaveUsada | null>;
  persona(id: string): Promise<{ id: string; es_superadmin: boolean; estado: string } | null>;
  membresias(persona: string): Promise<{ cliente_id: string; rol: string; en_prueba: boolean }[]>;
  clientes(): Promise<{ id: string; nombre: string }[]>;
  /** Publicaciones del cliente desde `desde` con su última métrica; `soloPersona` = solo las de esa persona. */
  metricas(cliente: string, desde: string, soloPersona: string | null): Promise<FilaMetrica[]>;
  clippers(cliente: string): Promise<Record<string, unknown>[]>;
  /** Cuentas del cliente; `soloClipper` = solo las suyas y las compartidas. */
  cuentas(cliente: string, soloClipper: string | null): Promise<Cuenta[]>;
  cuenta(id: string): Promise<Cuenta | null>;
  logs(cliente: string): Promise<Record<string, unknown>[]>;
  crearEncargo(e: EncargoNuevo): Promise<{ id: string; estado: string }>;
  anotar(a: Actividad): Promise<void>;
}

export const LIMITE_POR_MINUTO = 60;
const VERSIONES_MCP = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

type Json = Record<string, unknown>;

class ErrorHerramienta extends Error {
  constructor(readonly codigo: string, mensaje: string, readonly resultado = "error") {
    super(mensaje);
  }
}

const respuesta = (cuerpo: unknown, estado = 200, cabeceras: Record<string, string> = {}) =>
  new Response(cuerpo === null ? null : JSON.stringify(cuerpo), {
    status: estado,
    headers: cuerpo === null ? cabeceras : { "Content-Type": "application/json", ...cabeceras },
  });

const errorHttp = (estado: number, codigo: string, mensaje: string, cabeceras: Record<string, string> = {}) =>
  respuesta({ error: { codigo, mensaje } }, estado, { ...cabeceras, ...(estado === 401 ? { "WWW-Authenticate": 'Bearer realm="maestria-clips"' } : {}) });

const errorRpc = (id: unknown, code: number, message: string, estado = 200) => respuesta({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, estado);

// ---------- herramientas ----------

const PROP_CLIENTE = { type: "string", description: "Cliente: su id o parte de su nombre (p. ej. «hugo»)." };
const PROP_CONFIRMAR = { type: "boolean", description: "Sin esto solo se enseña la vista previa. Ponlo a true solo si la persona ha dicho que sí." };

interface Herramienta {
  nombre: string;
  descripcion: string;
  permiso: PermisoClave | null;
  propiedades: Json;
  requeridos: string[];
}

const HERRAMIENTAS: Herramienta[] = [
  { nombre: "clientes", descripcion: "Los clientes a los que llega esta clave, con tu rol en cada uno.", permiso: null, propiedades: {}, requeridos: [] },
  {
    nombre: "metricas",
    descripcion: "Métricas de las publicaciones de un cliente en los últimos días (vistas, likes, comentarios, compartidos).",
    permiso: "leer_metricas",
    propiedades: { cliente: PROP_CLIENTE, dias: { type: "integer", description: "Días hacia atrás (1–365; 7 si no se dice)." } },
    requeridos: ["cliente"],
  },
  { nombre: "clippers", descripcion: "Los clippers de un cliente y si están en prueba o con el check.", permiso: "leer_clippers", propiedades: { cliente: PROP_CLIENTE }, requeridos: ["cliente"] },
  { nombre: "cuentas", descripcion: "Las cuentas sociales de un cliente.", permiso: "gestionar_cuentas", propiedades: { cliente: PROP_CLIENTE }, requeridos: ["cliente"] },
  {
    nombre: "crear_versiones",
    descripcion: "Pide crear versiones de un bruto con un estilo. Se hace como encargo en tu app. Primero vista previa; con confirmar: true se encarga.",
    permiso: "crear_versiones",
    propiedades: {
      cliente: PROP_CLIENTE,
      bruto: { type: "string", description: "El bruto: su id o su nombre de archivo." },
      estilo: { type: "string", description: "El estilo (opcional)." },
      cuantas: { type: "integer", description: "Cuántas versiones (1–10; 3 si no se dice)." },
      confirmar: PROP_CONFIRMAR,
    },
    requeridos: ["cliente", "bruto"],
  },
  {
    nombre: "publicar",
    descripcion: "Pide publicar una versión en una cuenta. Lo hace la app del clipper dueño de la cuenta (encargo). Primero vista previa; con confirmar: true se encarga.",
    permiso: "publicar",
    propiedades: {
      cliente: PROP_CLIENTE,
      cuenta: { type: "string", description: "Id de la cuenta social (herramienta cuentas)." },
      version: { type: "string", description: "Id de la versión que se publica." },
      tipo: { type: "string", enum: ["trial", "feed"], description: "Trial Reel o feed (trial si no se dice)." },
      descripcion: { type: "string", description: "Texto de la publicación (opcional)." },
      confirmar: PROP_CONFIRMAR,
    },
    requeridos: ["cliente", "cuenta", "version"],
  },
  { nombre: "logs", descripcion: "Lo último que ha pasado en un cliente (actividad).", permiso: "ver_logs", propiedades: { cliente: PROP_CLIENTE }, requeridos: ["cliente"] },
];

function listaHerramientas() {
  return HERRAMIENTAS.map((h) => ({
    name: h.nombre,
    description: h.descripcion,
    inputSchema: { type: "object", properties: h.propiedades, required: h.requeridos, additionalProperties: false },
  }));
}

const sinAcentos = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

function texto(a: Json, k: string, obligatorio = true): string | undefined {
  const v = a[k];
  if (typeof v === "string" && v.trim()) return v.trim();
  if (obligatorio) throw new ErrorHerramienta("falta_dato", `Falta «${k}».`, "error");
  return undefined;
}

function entero(a: Json, k: string, porDefecto: number, min: number, max: number): number {
  const v = a[k] === undefined ? porDefecto : Number(a[k]);
  if (!Number.isInteger(v) || v < min || v > max) throw new ErrorHerramienta("dato_malo", `«${k}» va de ${min} a ${max}.`, "error");
  return v;
}

interface Contexto {
  almacen: Almacen;
  clave: ClaveUsada;
  quien: Actividad["quien"];
  ahora: Date;
  /** Lo que se anota en actividad (lo va rellenando la herramienta). */
  cliente_id: string | null;
  rol: Rol | null;
}

interface ClienteVisible {
  id: string;
  nombre: string;
  rol: Rol;
  en_prueba: boolean;
}

/** Clientes visibles con el rol de AHORA (se lee en cada petición, nunca se guarda con la clave). */
async function clientesVisibles(ctx: Contexto): Promise<ClienteVisible[]> {
  const persona = await ctx.almacen.persona(ctx.clave.persona_id);
  if (!persona || persona.estado !== "activa") return [];
  const todos = await ctx.almacen.clientes();
  if (persona.es_superadmin) return todos.map((c) => ({ ...c, rol: "superadmin" as Rol, en_prueba: false }));
  const ms = await ctx.almacen.membresias(ctx.clave.persona_id);
  return todos.flatMap((c) => {
    const m = ms.find((x) => x.cliente_id === c.id);
    return m ? [{ ...c, rol: m.rol as Rol, en_prueba: m.en_prueba }] : [];
  });
}

async function resolverCliente(ctx: Contexto, a: Json): Promise<ClienteVisible> {
  const buscado = texto(a, "cliente")!;
  const visibles = await clientesVisibles(ctx);
  const exacto = visibles.find((c) => c.id === buscado) ?? visibles.find((c) => sinAcentos(c.nombre) === sinAcentos(buscado));
  const encontrados = exacto ? [exacto] : visibles.filter((c) => sinAcentos(c.nombre).includes(sinAcentos(buscado)));
  if (encontrados.length === 0) throw new ErrorHerramienta("cliente_no_encontrado", `No encuentro el cliente «${buscado}» entre los tuyos. Mira la herramienta clientes.`, "error");
  if (encontrados.length > 1) {
    throw new ErrorHerramienta("cliente_ambiguo", `«${buscado}» vale para varios clientes: ${encontrados.map((c) => c.nombre).join(", ")}. Usa su id.`, "error");
  }
  const c = encontrados[0];
  ctx.cliente_id = c.id;
  ctx.rol = c.rol;
  return c;
}

const NOMBRE_PERMISO: Record<PermisoClave, string> = {
  leer_metricas: "leer métricas",
  leer_clippers: "leer clippers",
  crear_versiones: "crear versiones",
  publicar: "publicar",
  gestionar_cuentas: "gestionar cuentas",
  ver_logs: "ver logs",
};

function exigir(ctx: Contexto, c: ClienteVisible, permiso: PermisoClave): void {
  if (!permitido(ctx.clave.permisos, permiso, c.rol, c.en_prueba)) {
    const porClave = !ctx.clave.permisos.includes(permiso);
    // Tabla §5: el clipper publica solo «tras el check» (membresia.en_prueba = false, leído en cada petición).
    if (!porClave && permiso === "publicar" && c.rol === "clipper" && c.en_prueba) {
      throw new ErrorHerramienta("sin_permiso", "Sin permiso: en prueba, envíalo a revisión. Un clipper publica directo solo cuando tiene el check.", "sin_permiso");
    }
    throw new ErrorHerramienta(
      "sin_permiso",
      porClave
        ? `No tienes permiso para ${NOMBRE_PERMISO[permiso]} con esta clave.`
        : `No tienes permiso para ${NOMBRE_PERMISO[permiso]} en ${c.nombre}: tu rol (${c.rol}${c.rol === "clipper" && c.en_prueba ? ", en prueba" : ""}) no lo permite.`,
      "sin_permiso",
    );
  }
}

interface Resultado {
  datos: Json;
  texto: string;
  resultado: "ok" | "vista_previa";
}

const VISTA_PREVIA = "Repite la llamada con confirmar: true para hacerlo.";

async function ejecutar(ctx: Contexto, nombre: string, a: Json): Promise<Resultado> {
  if (nombre === "clientes") {
    const lista = await clientesVisibles(ctx);
    return {
      datos: { clientes: lista.map((c) => ({ id: c.id, nombre: c.nombre, rol: c.rol })) },
      texto: lista.length ? lista.map((c) => `${c.nombre} (${c.id}) · ${c.rol}`).join("\n") : "Esta clave no llega a ningún cliente.",
      resultado: "ok",
    };
  }
  const h = HERRAMIENTAS.find((x) => x.nombre === nombre)!;
  const c = await resolverCliente(ctx, a);
  exigir(ctx, c, h.permiso!);
  const soloYo = c.rol === "clipper" ? ctx.clave.persona_id : null;

  switch (nombre) {
    case "metricas": {
      const dias = entero(a, "dias", 7, 1, 365);
      const desde = new Date(ctx.ahora.getTime() - dias * 86_400_000).toISOString();
      const filas = await ctx.almacen.metricas(c.id, desde, soloYo);
      const suma = (k: "vistas" | "likes" | "comentarios" | "compartidos") => filas.reduce((s, f) => s + (f[k] ?? 0), 0);
      const datos = {
        cliente_id: c.id,
        cliente: c.nombre,
        dias,
        publicaciones: filas.length,
        vistas: suma("vistas"),
        likes: suma("likes"),
        comentarios: suma("comentarios"),
        compartidos: suma("compartidos"),
        detalle: filas,
      };
      return {
        datos,
        texto: `${c.nombre} · últimos ${dias} días: ${datos.publicaciones} publicaciones, ${datos.vistas} vistas, ${datos.likes} likes, ${datos.comentarios} comentarios, ${datos.compartidos} compartidos.`,
        resultado: "ok",
      };
    }
    case "clippers": {
      const lista = await ctx.almacen.clippers(c.id);
      return { datos: { cliente_id: c.id, clippers: lista }, texto: `${c.nombre}: ${lista.length} clippers.`, resultado: "ok" };
    }
    case "cuentas": {
      const lista = await ctx.almacen.cuentas(c.id, soloYo);
      return {
        datos: { cliente_id: c.id, cuentas: lista },
        texto: lista.length ? lista.map((x) => `${x.red} ${x.usuario} (${x.id})${x.compartida ? " · compartida" : ""}`).join("\n") : `${c.nombre} no tiene cuentas.`,
        resultado: "ok",
      };
    }
    case "logs": {
      const lista = await ctx.almacen.logs(c.id);
      return { datos: { cliente_id: c.id, actividad: lista }, texto: `${c.nombre}: ${lista.length} entradas de actividad.`, resultado: "ok" };
    }
    case "crear_versiones": {
      const datos = { bruto: texto(a, "bruto")!, estilo: texto(a, "estilo", false) ?? null, cuantas: entero(a, "cuantas", 3, 1, 10), origen: "mcp", clave: ctx.clave.nombre };
      const encargo: EncargoNuevo = { cliente_id: c.id, pedido_por: ctx.clave.persona_id, ejecuta: ctx.clave.persona_id, tipo: "crear_versiones", datos };
      const que = `Crear ${datos.cuantas} versiones de «${datos.bruto}»${datos.estilo ? ` con el estilo «${datos.estilo}»` : ""} en ${c.nombre}. Lo hará tu app cuando esté abierta.`;
      return await confirmarOEnseñar(ctx, a, encargo, que);
    }
    case "publicar": {
      const cuenta = await ctx.almacen.cuenta(texto(a, "cuenta")!);
      if (!cuenta || cuenta.cliente_id !== c.id) throw new ErrorHerramienta("cuenta_no_encontrada", "Esa cuenta no es de este cliente. Mira la herramienta cuentas.", "error");
      // Como la RLS de encargo: el clipper solo pide para sí (y solo en su cuenta o en una compartida).
      if (c.rol === "clipper" && cuenta.clipper_id !== ctx.clave.persona_id && !cuenta.compartida) {
        throw new ErrorHerramienta("sin_permiso", "No tienes permiso para publicar en una cuenta de otro clipper.", "sin_permiso");
      }
      const tipo = texto(a, "tipo", false) ?? "trial";
      if (tipo !== "trial" && tipo !== "feed") throw new ErrorHerramienta("dato_malo", "«tipo» es trial o feed.", "error");
      const ejecuta = c.rol === "clipper" ? ctx.clave.persona_id : (cuenta.clipper_id ?? ctx.clave.persona_id);
      const datos = { cuenta_social_id: cuenta.id, version_id: texto(a, "version")!, tipo, descripcion: texto(a, "descripcion", false) ?? null, origen: "mcp", clave: ctx.clave.nombre };
      const encargo: EncargoNuevo = { cliente_id: c.id, pedido_por: ctx.clave.persona_id, ejecuta, tipo: "publicar", datos };
      const que = `Publicar la versión ${datos.version_id} como ${tipo === "trial" ? "Trial Reel" : "feed"} en ${cuenta.red} ${cuenta.usuario} (${c.nombre}). Lo hará la app de quien lleva la cuenta, con las reglas de publicación.`;
      return await confirmarOEnseñar(ctx, a, encargo, que);
    }
  }
  throw new ErrorHerramienta("desconocida", `No conozco la herramienta ${nombre}.`);
}

async function confirmarOEnseñar(ctx: Contexto, a: Json, encargo: EncargoNuevo, que: string): Promise<Resultado> {
  if (a.confirmar !== true) {
    return {
      datos: { vista_previa: true, que_pasara: que, encargo: { tipo: encargo.tipo, ejecuta: encargo.ejecuta, datos: encargo.datos }, confirmar: VISTA_PREVIA },
      texto: `VISTA PREVIA (no se ha hecho nada todavía)\n${que}\n${VISTA_PREVIA}`,
      resultado: "vista_previa",
    };
  }
  const hecho = await ctx.almacen.crearEncargo(encargo);
  return {
    datos: { encargo_id: hecho.id, estado: hecho.estado, que_pasara: que },
    texto: `Encargo ${hecho.id} creado (${hecho.estado}). ${que}`,
    resultado: "ok",
  };
}

// ---------- HTTP ----------

export interface Dependencias {
  almacen: Almacen;
  ahora?: () => Date;
}

export function crearManejador(deps: Dependencias): (req: Request) => Promise<Response> {
  const ahora = deps.ahora ?? (() => new Date());
  return async (req) => {
    const quien: Actividad["quien"] = req.headers.get("X-Mclips-Quien") === "claude_cli" ? "claude_cli" : "claude_mcp";
    const bearer = /^Bearer\s+(\S+)$/i.exec(req.headers.get("Authorization") ?? "")?.[1] ?? "";
    if (!bearer.startsWith("mc_live_")) return errorHttp(401, "sin_clave", "Falta la clave: Authorization: Bearer mc_live_…");
    const clave = await deps.almacen.usarClave(bearer);
    if (!clave) return errorHttp(401, "clave_mala", "Esa clave no existe.");
    const anotar = (a: Partial<Actividad> & { tipo: string; resultado: string }) =>
      deps.almacen
        .anotar({ cliente_id: null, rol: null, detalle: null, ...a, persona_id: clave.persona_id, quien, clave_nombre: clave.nombre, donde: "mcp" })
        .catch((e) => console.error("[mcp] no pude anotar la actividad:", e));
    if (clave.estado !== "activa") {
      await anotar({ tipo: "mcp.entrar", resultado: clave.estado });
      return errorHttp(401, `clave_${clave.estado}`, clave.estado === "revocada" ? "Esta clave está revocada." : "Esta clave ha caducado.");
    }
    if (clave.usos_minuto > LIMITE_POR_MINUTO) {
      await anotar({ tipo: "mcp.entrar", resultado: "limite" });
      return errorHttp(429, "demasiadas_peticiones", `Esta clave pasa de ${LIMITE_POR_MINUTO} peticiones por minuto. Espera un poco.`, { "Retry-After": "60" });
    }

    if (req.method === "GET" || req.method === "DELETE") return respuesta(null, 405, { Allow: "POST" });
    if (req.method !== "POST") return respuesta(null, 405, { Allow: "POST" });
    let msg: Json;
    try {
      msg = await req.json();
    } catch {
      return errorRpc(null, -32700, "JSON no válido.", 400);
    }
    if (!msg || typeof msg !== "object" || Array.isArray(msg) || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
      return errorRpc((msg as Json | null)?.id, -32600, "Petición JSON-RPC no válida.", 400);
    }
    if (msg.id === undefined) return respuesta(null, 202); // notificación (p. ej. notifications/initialized)
    const params = (msg.params ?? {}) as Json;
    const ok = (result: unknown) => respuesta({ jsonrpc: "2.0", id: msg.id, result });

    switch (msg.method) {
      case "initialize": {
        const pedida = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
        return ok({
          protocolVersion: VERSIONES_MCP.includes(pedida) ? pedida : VERSIONES_MCP[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "maestria-clips", version: "2.0.0" },
          instructions: "Maestria Clips: métricas, clippers, cuentas, crear versiones, publicar (vista previa y confirmar: true) y logs. Cada uso queda en Logs con el nombre de la clave.",
        });
      }
      case "ping":
        return ok({});
      case "tools/list":
        return ok({ tools: listaHerramientas() });
      case "tools/call": {
        const nombre = typeof params.name === "string" ? params.name : "";
        if (!HERRAMIENTAS.some((h) => h.nombre === nombre)) return errorRpc(msg.id, -32602, `No conozco la herramienta «${nombre}».`);
        const args = (params.arguments && typeof params.arguments === "object" ? params.arguments : {}) as Json;
        const ctx: Contexto = { almacen: deps.almacen, clave, quien, ahora: ahora(), cliente_id: null, rol: null };
        const detalle = Object.fromEntries(Object.entries(args).filter(([, v]) => ["string", "number", "boolean"].includes(typeof v)));
        try {
          const r = await ejecutar(ctx, nombre, args);
          await anotar({ cliente_id: ctx.cliente_id, rol: ctx.rol, tipo: `mcp.${nombre}`, resultado: r.resultado, detalle });
          return ok({ content: [{ type: "text", text: r.texto }], structuredContent: r.datos });
        } catch (e) {
          const err = e instanceof ErrorHerramienta ? e : new ErrorHerramienta("error_interno", "Algo salió mal en el servidor. Queda anotado.");
          if (!(e instanceof ErrorHerramienta)) console.error("[mcp]", e);
          await anotar({ cliente_id: ctx.cliente_id, rol: ctx.rol, tipo: `mcp.${nombre}`, resultado: err.resultado, detalle: { ...detalle, codigo: err.codigo } });
          return ok({ isError: true, content: [{ type: "text", text: err.message }], structuredContent: { error: { codigo: err.codigo, mensaje: err.message } } });
        }
      }
      default:
        return errorRpc(msg.id, -32601, `Método no soportado: ${msg.method}.`);
    }
  };
}
