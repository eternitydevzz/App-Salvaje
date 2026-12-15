// Claves de servicios cifradas con AES-256-GCM. La clave maestra vive en el llavero del sistema (research.md).
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";

const SERVICIO_LLAVERO = "maestria-clips";
/** En simulación (MCLIPS_SIMULAR=1) la clave maestra va aparte: las pruebas y los ensayos nunca tocan el elemento real del dueño. */
const SERVICIO_LLAVERO_SIMULACION = "maestria-clips-simulacion";
const CUENTA_LLAVERO = "clave-maestra";

/** Servicio del llavero según el entorno: «maestria-clips-simulacion» con MCLIPS_SIMULAR=1; si no, «maestria-clips». */
export function servicioLlavero(entorno: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env): string {
  return entorno.MCLIPS_SIMULAR === "1" ? SERVICIO_LLAVERO_SIMULACION : SERVICIO_LLAVERO;
}

/** Formato: v1:<iv base64>:<etiqueta base64>:<datos base64>. */
export function cifrar(texto: string, clave: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", clave, iv);
  const datos = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), datos.toString("base64")].join(":");
}

export function descifrar(cifrado: string, clave: Buffer): string {
  const [version, iv, etiqueta, datos] = cifrado.split(":");
  if (version !== "v1" || !iv || !etiqueta || datos === undefined) throw new Error("Formato de cifrado desconocido");
  const d = createDecipheriv("aes-256-gcm", clave, Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(etiqueta, "base64"));
  return Buffer.concat([d.update(Buffer.from(datos, "base64")), d.final()]).toString("utf8");
}

const CODIGO_YA_EXISTE = 45; // `security`: ya existe (otro proceso la creó antes)
const CODIGO_NO_ENCONTRADO = 44; // `security`: el elemento no existe en el llavero

/** `entrada` es lo que se escribe por la entrada estándar del programa (así un secreto nunca va en los argumentos). */
type Orden = (programa: string, args: string[], entrada?: string) => string;

const ordenReal: Orden = (programa, args, entrada) =>
  execFileSync(programa, args, { encoding: "utf8", input: entrada ?? "", stdio: ["pipe", "pipe", "ignore"] });

/**
 * Llavero de macOS mediante la orden `security`. Crea la clave maestra solo si el llavero dice que no existe:
 * cualquier otro fallo (bloqueado, acceso denegado) se propaga, para no sobrescribir una clave que ya cifra datos.
 * La clave nueva se guarda con `security -i` (órdenes por la entrada estándar): así no aparece en los argumentos del proceso
 * (`ps`). Comprobado con un llavero temporal: el código de salida refleja el fallo de la orden (44 no existe, 45 ya existe).
 */
export function claveDelLlaveroMac(ejecutar: Orden = ordenReal, servicio: string = servicioLlavero()): Buffer {
  try {
    const hex = ejecutar("security", ["find-generic-password", "-s", servicio, "-a", CUENTA_LLAVERO, "-w"]).trim();
    return Buffer.from(hex, "hex");
  } catch (e) {
    if ((e as { status?: number }).status !== CODIGO_NO_ENCONTRADO) {
      throw new Error("No se pudo leer el llavero del sistema. Desbloquéalo o concede acceso y vuelve a intentarlo.");
    }
    const nueva = randomBytes(32).toString("hex");
    try {
      ejecutar("security", ["-i"], `add-generic-password -s ${servicio} -a ${CUENTA_LLAVERO} -w ${nueva}\n`);
    } catch (e2) {
      // Otro proceso la creó justo antes (45 = ya existe): se usa la que ganó, nunca la nuestra.
      if ((e2 as { status?: number }).status !== CODIGO_YA_EXISTE) throw e2;
      return Buffer.from(ejecutar("security", ["find-generic-password", "-s", servicio, "-a", CUENTA_LLAVERO, "-w"]).trim(), "hex");
    }
    return Buffer.from(nueva, "hex");
  }
}

let proveedor: () => Buffer = () => {
  if (process.platform !== "darwin") {
    throw new Error("El llavero de este sistema aún no está soportado (Windows llega en la Fase 9)");
  }
  return claveDelLlaveroMac();
};
let cache: Buffer | null = null;

export function claveMaestra(): Buffer {
  if (!cache) {
    const clave = proveedor();
    if (clave.length !== 32) throw new Error("La clave maestra no tiene 32 bytes");
    cache = clave;
  }
  return cache;
}

/** Solo para pruebas: sustituye el llavero por una clave en memoria. */
export function fijarProveedorClave(nuevo: () => Buffer): void {
  proveedor = nuevo;
  cache = null;
}
