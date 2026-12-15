"use client";
// Pantalla Sistema (A7): versión y estado (GET /api/sistema), espacio en disco con su aviso (GET /api/sistema/disco, FR-039),
// «Actualizar» (hoy 501: se enseña la instrucción del doble clic en «Actualizar Maestria Clips.command», sin fingir que funciona, FR-005) y las claves de
// mclips y del MCP (GET/POST/DELETE /api/claves-cli, FR-035). La clave completa solo vive en el estado de React mientras se
// enseña una vez: nunca se guarda en el navegador ni se escribe en la consola.
import { useState } from "react";
import { llamar } from "@/lib/llamar";
import { cuerpoClaveCli, estadoClaveCli, formatoBytes, resultadoActualizar, resumenLimpieza, cuerpoConfirmarLimpieza, type VistaLimpieza } from "@/lib/configuracion-ui";
import { Copy, Download, Eraser, HardDrive, KeyRound, Plus, Server, Trash2 } from "lucide-react";
import { AvisoFallo } from "./Estados";
import { Esqueleto } from "./Logs";
import { useCarga } from "./useCarga";
import { useIdioma } from "./Idioma";
import { ListaRequisitos } from "./Onboarding";
import type { ClaveTexto } from "@/i18n/textos";

interface Sistema { version: string; carpeta_datos: string; node: string; plataforma: string; simulando: boolean }
interface Disco { carpeta: string; libre_bytes: number; usado_por_la_app_bytes: number; carpetas: { nombre: string; bytes: number }[]; aviso: string | null }
interface ClaveCli { id: string; nombre: string; rol: string; creado_en: string; ultimo_uso: string | null; anulada_en: string | null }

function useFecha() {
  const { idioma } = useIdioma();
  return (iso: string) => new Date(iso).toLocaleString(idioma === "en" ? "en-GB" : "es-ES", { dateStyle: "medium", timeStyle: "short" });
}

function Fila({ nombre, children }: { nombre: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--borde)] py-2 last:border-b-0">
      <dt className="sub min-w-[140px]">{nombre}</dt>
      <dd className="min-w-0 flex-1 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function Estado() {
  const { t } = useIdioma();
  const s = useCarga<Sistema>("/api/sistema");
  const [actualizando, setActualizando] = useState(false);
  const [resultado, setResultado] = useState<"hecho" | "instruccion" | "fallo" | null>(null);

  async function actualizar() {
    setActualizando(true);
    setResultado(null);
    const r = await llamar("/api/sistema/actualizar", { metodo: "POST" });
    setActualizando(false);
    setResultado(resultadoActualizar(r.estado, r.error?.codigo));
  }

  return (
    <div className="vidrio tarjeta">
      <h2 className="mb-2 flex items-center gap-2 text-base font-bold"><Server />{t("g.sis_estado")}</h2>
      {s.carga.cargando ? (
        <Esqueleto filas={4} alto="h-8" />
      ) : s.carga.fallo ? (
        <AvisoFallo tipo={s.carga.fallo} reintentar={s.recargar} />
      ) : (
        <dl>
          <Fila nombre={t("g.sis_version")}><b>{s.carga.datos.version}</b></Fila>
          <Fila nombre={t("g.sis_modo")}>
            <span className={`chip !whitespace-normal ${s.carga.datos.simulando ? "aviso" : "ok"}`}>{t(s.carga.datos.simulando ? "g.sis_simulando" : "g.sis_real")}</span>
          </Fila>
          <Fila nombre={t("g.sis_carpeta")}><code className="clave inline-block max-w-full [overflow-wrap:anywhere]">{s.carga.datos.carpeta_datos}</code></Fila>
          <Fila nombre={t("g.sis_entorno")}>{`Node ${s.carga.datos.node} · ${s.carga.datos.plataforma}`}</Fila>
        </dl>
      )}
      <div className="mt-4 flex flex-col gap-2 border-t border-[var(--borde)] pt-4">
        <h3 className="titulo-seccion">{t("g.sis_actualizar_titulo")}</h3>
        <p className="sub">{t("g.sis_actualizar_sub")}</p>
        <div>
          <button type="button" className="btn btn-borde" onClick={() => void actualizar()} disabled={actualizando}>
            <Download />
            {actualizando ? t("g.sis_actualizando") : t("g.sis_actualizar")}
          </button>
        </div>
        {resultado === "instruccion" && (
          <div role="status" className="aviso-caja info flex flex-col gap-2">
            <span>{t("g.sis_actualizar_instruccion")}</span>
            <code className="codigo w-full">mac/Actualizar Maestria Clips.command</code>
          </div>
        )}
        {resultado === "hecho" && <p role="status" className="aviso-caja info">{t("g.sis_actualizar_hecho")}</p>}
        {resultado === "fallo" && <p role="alert" className="aviso-caja">{t("g.sis_actualizar_fallo")}</p>}
      </div>
    </div>
  );
}

function EspacioDisco({ vuelta }: { vuelta: number }) {
  const { t, idioma } = useIdioma();
  const d = useCarga<Disco>(`/api/sistema/disco?v=${vuelta}`);
  return (
    <div className="vidrio tarjeta">
      <h2 className="mb-2 flex items-center gap-2 text-base font-bold"><HardDrive />{t("g.sis_disco")}</h2>
      {d.carga.cargando ? (
        <Esqueleto filas={3} alto="h-8" />
      ) : d.carga.fallo ? (
        <AvisoFallo tipo={d.carga.fallo} reintentar={d.recargar} />
      ) : (
        <>
          {d.carga.datos.aviso && (
            <p role="alert" className="aviso-caja mb-3">{t("g.sis_poco_disco", { libre: formatoBytes(d.carga.datos.libre_bytes, idioma) })}</p>
          )}
          <dl>
            <Fila nombre={t("g.sis_libre")}><b>{formatoBytes(d.carga.datos.libre_bytes, idioma)}</b></Fila>
            <Fila nombre={t("g.sis_usado")}>{formatoBytes(d.carga.datos.usado_por_la_app_bytes, idioma)}</Fila>
          </dl>
          {d.carga.datos.carpetas.length > 0 && (
            <>
              <h3 className="titulo-seccion mt-4">{t("g.sis_por_carpeta")}</h3>
              <ul className="mt-1">
                {d.carga.datos.carpetas.map((c) => (
                  <li key={c.nombre} className="flex items-center justify-between gap-3 border-b border-[var(--borde)] py-2 last:border-b-0">
                    <code className="clave min-w-0 [overflow-wrap:anywhere]">{c.nombre}/</code>
                    <span className="sub whitespace-nowrap">{formatoBytes(c.bytes, idioma)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="sub mt-3">{t("g.sis_no_borra")}</p>
        </>
      )}
    </div>
  );
}

/** Texto del fallo al limpiar: sin red, el mensaje común (antes salía «No se pudo limpiar: » sin nada detrás). */
export function textoFalloLimpieza(e: { codigo: string; mensaje: string }, t: (clave: ClaveTexto, vars?: Record<string, string | number>) => string): string {
  return t("g.lim_fallo", { mensaje: e.codigo === "error_red" || !e.mensaje ? t("app.error_red") : e.mensaje });
}

/** B7 · «Limpiar lo publicado» (regla 21): vista previa con la lista y confirmación con el token. Nunca borra sin confirmar. */
function LimpiarPublicado({ alLimpiar }: { alLimpiar: () => void }) {
  const { t, idioma } = useIdioma();
  const [vista, setVista] = useState<VistaLimpieza | null>(null);
  const [ocupado, setOcupado] = useState<"viendo" | "borrando" | null>(null);
  const [hecho, setHecho] = useState<{ borrados: number; liberados_bytes: number } | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);

  async function verVista() {
    setOcupado("viendo");
    setHecho(null);
    setFallo(null);
    const r = await llamar<VistaLimpieza>("/api/sistema/limpiar/vista-previa", { metodo: "POST", cuerpo: {} });
    setOcupado(null);
    if (r.error) return setFallo(textoFalloLimpieza(r.error, t));
    setVista(r.datos);
  }

  async function confirmar() {
    if (!vista) return;
    setOcupado("borrando");
    setFallo(null);
    const r = await llamar<{ borrados: number; liberados_bytes: number }>("/api/sistema/limpiar", { metodo: "POST", cuerpo: cuerpoConfirmarLimpieza(vista) });
    setOcupado(null);
    setVista(null);
    if (r.error) return setFallo(textoFalloLimpieza(r.error, t));
    setHecho(r.datos);
    alLimpiar();
  }

  const resumen = vista ? resumenLimpieza(vista, idioma) : null;
  return (
    <div className="vidrio tarjeta flex flex-col gap-2">
      <h2 className="flex items-center gap-2 text-base font-bold"><Eraser />{t("g.lim_titulo")}</h2>
      <p className="sub">{t("g.lim_sub")}</p>
      {!vista && (
        <div>
          <button type="button" className="btn btn-borde" onClick={() => void verVista()} disabled={ocupado !== null}>
            <Eraser />
            {ocupado === "viendo" ? t("g.lim_viendo") : t("g.lim_ver")}
          </button>
        </div>
      )}
      {vista && resumen && (resumen.vacia ? (
        <p role="status" className="aviso-caja info">{t("g.lim_nada")}</p>
      ) : (
        <div role="status" className="flex flex-col gap-2 rounded-2xl border border-[var(--borde-fuerte)] bg-[var(--solido)] p-4">
          <b>{t("g.lim_resumen", { n: String(resumen.n), tamano: resumen.tamano })}</b>
          <ul className="max-h-48 overflow-auto">
            {vista.archivos.map((a) => (
              <li key={a.version_id} className="flex justify-between gap-3 border-b border-[var(--borde)] py-1 last:border-b-0">
                <code className="clave min-w-0 [overflow-wrap:anywhere]">{a.ruta}</code>
                <span className="sub whitespace-nowrap">{formatoBytes(a.bytes, idioma)}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primario" onClick={() => void confirmar()} disabled={ocupado !== null}>
              <Trash2 />
              {ocupado === "borrando" ? t("g.lim_borrando") : t("g.lim_confirmar")}
            </button>
            <button type="button" className="btn btn-borde" onClick={() => setVista(null)} disabled={ocupado !== null}>{t("g.lim_cancelar")}</button>
          </div>
        </div>
      ))}
      {vista && resumen?.vacia && (
        <div><button type="button" className="btn btn-borde" onClick={() => setVista(null)}>{t("g.lim_cancelar")}</button></div>
      )}
      {hecho && <p role="status" className="aviso-caja info">{t("g.lim_hecho", { n: String(hecho.borrados), tamano: formatoBytes(hecho.liberados_bytes, idioma) })}</p>}
      {fallo && <p role="alert" className="aviso-caja [overflow-wrap:anywhere]">{fallo}</p>}
      <h3 className="titulo-seccion mt-3 border-t border-[var(--borde)] pt-4">{t("g.lim_mover_titulo")}</h3>
      <p className="sub">{t("g.lim_mover_sub")}</p>
      <code className="codigo">zsh mac/mover-datos.sh &quot;/Volumes/…/Maestria datos&quot;</code>
    </div>
  );
}

function ClaveNueva({ nombre, clave, alCerrar }: { nombre: string; clave: string; alCerrar: () => void }) {
  const { t } = useIdioma();
  const [copiada, setCopiada] = useState<boolean | null>(null);
  return (
    <div role="status" className="mt-3 flex flex-col gap-2 rounded-2xl border border-[var(--borde-fuerte)] bg-[var(--solido)] p-4">
      <b>{t("g.cla_nueva_titulo", { nombre })}</b>
      <p className="sub">{t("g.cla_nueva_aviso")}</p>
      <code className="codigo !text-[14px]" data-clave-nueva>{clave}</code>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-borde btn-peq"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(clave);
              setCopiada(true);
            } catch {
              setCopiada(false);
            }
          }}
        >
          <Copy className="i14" />
          {copiada ? t("g.cla_copiada") : t("g.cla_copiar")}
        </button>
        <button type="button" className="btn btn-primario btn-peq" onClick={alCerrar}>{t("g.cla_guardada")}</button>
      </div>
      {copiada === false && <p role="alert" className="aviso-caja">{t("g.cla_copiar_fallo")}</p>}
    </div>
  );
}

function ClavesCli() {
  const { t } = useIdioma();
  const fecha = useFecha();
  const claves = useCarga<{ claves: ClaveCli[] }>("/api/claves-cli");
  const [nombre, setNombre] = useState("");
  const [creando, setCreando] = useState(false);
  const [nueva, setNueva] = useState<{ nombre: string; clave: string } | null>(null);
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const [revocando, setRevocando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setFallo(null);
    const c = cuerpoClaveCli(nombre);
    if (!c.ok) return setFallo(t("g.cla_nombre_vacio"));
    setCreando(true);
    const r = await llamar<{ clave: string; clave_cli: ClaveCli }>("/api/claves-cli", { metodo: "POST", cuerpo: c.cuerpo });
    setCreando(false);
    if (r.error) return setFallo(r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
    setNueva({ nombre: r.datos.clave_cli.nombre, clave: r.datos.clave });
    setNombre("");
    claves.recargar();
  }

  async function revocar(id: string) {
    setRevocando(true);
    setFallo(null);
    const r = await llamar(`/api/claves-cli?id=${encodeURIComponent(id)}`, { metodo: "DELETE" });
    setRevocando(false);
    setConfirmar(null);
    if (r.error) return setFallo(r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
    claves.recargar();
  }

  const lista = claves.carga.cargando ? [] : (claves.carga.datos?.claves ?? []);
  return (
    <div className="vidrio tarjeta">
      <h2 className="flex items-center gap-2 text-base font-bold"><KeyRound />{t("g.cla_titulo")}</h2>
      <p className="sub mt-1">{t("g.cla_sub")}</p>

      <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => void crear(e)}>
        <label className="flex min-w-0 flex-1 basis-[220px] flex-col gap-1.5">
          <span className="text-[12px] font-semibold text-[var(--texto-2)]">{t("g.cla_nombre")}</span>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} autoComplete="off" placeholder="Claude Code" />
        </label>
        <button type="submit" className="btn btn-primario" disabled={creando || !nombre.trim()}><Plus />{creando ? t("g.cla_creando") : t("g.cla_crear")}</button>
      </form>
      {nueva && <ClaveNueva nombre={nueva.nombre} clave={nueva.clave} alCerrar={() => setNueva(null)} />}
      {fallo && <p role="alert" className="aviso-caja mt-3 [overflow-wrap:anywhere]">{fallo}</p>}

      <h3 className="titulo-seccion mt-5 border-t border-[var(--borde)] pt-4">{t("g.cla_lista")}</h3>
      {claves.carga.cargando ? (
        <div className="mt-2"><Esqueleto filas={2} /></div>
      ) : claves.carga.fallo ? (
        <AvisoFallo tipo={claves.carga.fallo} reintentar={claves.recargar} />
      ) : lista.length === 0 ? (
        <p className="vacio">{t("g.cla_vacio")}</p>
      ) : (
        <ul className="mt-1 flex flex-col">
          {lista.map((c) => {
            const estado = estadoClaveCli(c);
            return (
              <li key={c.id} className="flex flex-col gap-2 border-b border-[var(--borde)] py-2.5 last:border-b-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="clave [overflow-wrap:anywhere]">{c.nombre}</span>
                  <span className={`chip ${estado === "activa" ? "ok" : "gris"}`}>{t(estado === "activa" ? "g.cla_activa" : "g.cla_anulada")}</span>
                  <span className="sub">
                    {t("g.cla_creada", { fecha: fecha(c.creado_en) })} · {c.ultimo_uso ? t("g.cla_uso", { fecha: fecha(c.ultimo_uso) }) : t("g.cla_sin_uso")}
                  </span>
                  {estado === "activa" && confirmar !== c.id && (
                    <button type="button" className="btn btn-borde btn-peq sm:ml-auto" onClick={() => setConfirmar(c.id)}><Trash2 className="i14" />{t("g.cla_revocar")}</button>
                  )}
                </div>
                {confirmar === c.id && (
                  <div role="alertdialog" aria-label={t("g.cla_revocar")} className="aviso-caja flex flex-col gap-2">
                    <span>{t("g.cla_confirmar", { nombre: c.nombre })}</span>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="btn btn-peligro" disabled={revocando} onClick={() => void revocar(c.id)}>
                        {revocando ? t("g.cla_revocando") : t("g.cla_si_revocar")}
                      </button>
                      <button type="button" className="btn btn-borde" disabled={revocando} onClick={() => setConfirmar(null)}>{t("g.cla_cancelar")}</button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function GSistema() {
  const { t } = useIdioma();
  const [vueltaDisco, setVueltaDisco] = useState(0);
  return (
    <section className="entra flex flex-col gap-4" aria-labelledby="titulo-pantalla">
      <div>
        {/* El título se ve en la cabecera azul: aquí solo para lectores de pantalla. */}
        <h1 id="titulo-pantalla" className="sr-only">{t("g.sis_titulo")}</h1>
        <p className="sub">{t("g.sis_sub")}</p>
      </div>
      {/* Como la maqueta («claves»): las claves de Claude arriba y, debajo, tarjetas de dos en dos en pantallas anchas. */}
      <ClavesCli />
      <div className="rejilla g2 items-start">
        <Estado />
        <EspacioDisco vuelta={vueltaDisco} />
      </div>
      <div className="rejilla g2 items-start">
        <div className="vidrio tarjeta">
          <ListaRequisitos nivel="h2" />
        </div>
        <LimpiarPublicado alLimpiar={() => setVueltaDisco((v) => v + 1)} />
      </div>
    </section>
  );
}
