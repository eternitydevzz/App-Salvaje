"use client";
// «Música» en Mi marca (diseño 2026-12-14, parte B; regla 55): las pistas de la marca con su nombre, su duración y un
// reproductor (GET /api/marca/musica/:id/audio, con Range), «Subir pista» (MP3, M4A o WAV, ≤ 30 MB, 5 s–15 min) y
// «Borrar» con confirmación en la propia fila. Claude la pone de fondo cuando se la piden en el chat.
import { useRef, useState } from "react";
import { Music, Trash2, Upload } from "lucide-react";
import { llamar } from "@/lib/llamar";
import { traducirError } from "@/lib/errores-ui";
import { ACEPTA_MUSICA, MAXIMO_PISTA_BYTES, duracionPista, type PistaPublica } from "@/lib/musica-ui";
import { AvisoFallo } from "./Estados";
import { Esqueleto } from "./Logs";
import { useCarga } from "./useCarga";
import { EVENTO_MARCA_CAMBIADA } from "./GProgresoMarca";
import { useIdioma } from "./Idioma";

const ET = "text-[12px] font-semibold text-[var(--texto-2)]";
type ErrorApi = { codigo: string; mensaje: string; mensaje_en?: string };

export function GMusicaMarca() {
  const { t, idioma } = useIdioma();
  const lista = useCarga<{ pistas: PistaPublica[] }>("/api/marca/musica");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const [borrando, setBorrando] = useState<string | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [hecho, setHecho] = useState<string | null>(null);
  const entrada = useRef<HTMLInputElement>(null);

  const mensaje = (e: ErrorApi) => (e.codigo === "error_red" ? t("app.error_red") : traducirError(e, idioma).mensaje);

  async function subir(e: React.FormEvent) {
    e.preventDefault();
    setFallo(null);
    setHecho(null);
    if (!archivo) return;
    if (archivo.size > MAXIMO_PISTA_BYTES) return setFallo(t("mus.grande"));
    setSubiendo(true);
    const form = new FormData();
    form.set("archivo", archivo);
    let r: { error?: ErrorApi; datos?: PistaPublica };
    try {
      const res = await fetch("/api/marca/musica", { method: "POST", body: form, credentials: "same-origin", cache: "no-store" });
      const json = await res.json().catch(() => null);
      r = res.ok && json ? { datos: json } : { error: json?.error ?? { codigo: "error_red", mensaje: "" } };
    } catch {
      r = { error: { codigo: "error_red", mensaje: "" } };
    }
    setSubiendo(false);
    if (r.error || !r.datos) return setFallo(mensaje(r.error ?? { codigo: "error_red", mensaje: "" }));
    setHecho(t("mus.subida", { nombre: r.datos.nombre }));
    setArchivo(null);
    if (entrada.current) entrada.current.value = "";
    lista.refrescar();
    window.dispatchEvent(new Event(EVENTO_MARCA_CAMBIADA));
  }

  async function borrar(p: PistaPublica) {
    setFallo(null);
    setHecho(null);
    setBorrando(p.id);
    const r = await llamar<{ id: string; borrada: boolean }>(`/api/marca/musica/${p.id}`, { metodo: "DELETE" });
    setBorrando(null);
    setConfirmar(null);
    if (r.error) return setFallo(mensaje(r.error));
    setHecho(t("mus.borrada"));
    lista.refrescar();
    window.dispatchEvent(new Event(EVENTO_MARCA_CAMBIADA));
  }

  const pistas = lista.carga.cargando || lista.carga.fallo ? [] : lista.carga.datos.pistas;
  return (
    <div id="marca-musica" className="vidrio tarjeta scroll-mt-4" data-musica-marca>
      <h2 className="flex items-center gap-2 text-base font-bold"><Music aria-hidden="true" />{t("mus.titulo")}</h2>
      <p className="sub mt-1">{t("mus.sub")}</p>
      <p className="aviso-caja info mt-3">{t("mus.aviso")}</p>
      {lista.carga.cargando ? (
        <div className="mt-3"><Esqueleto filas={2} /></div>
      ) : lista.carga.fallo ? (
        <AvisoFallo tipo={lista.carga.fallo} reintentar={lista.recargar} />
      ) : pistas.length === 0 ? (
        <p className="sub mt-3">{t("mus.vacio")}</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {pistas.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 rounded-[14px] border border-[var(--borde)] bg-[var(--panel-2)] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{p.nombre}</span>
                <span className="chip gris">{duracionPista(p.duracion_s)}</span>
                {confirmar !== p.id && (
                  <button type="button" className="btn btn-borde btn-peq" disabled={borrando !== null} onClick={() => setConfirmar(p.id)}>
                    <Trash2 className="i14" />
                    {t("mus.borrar")}
                  </button>
                )}
              </div>
              <audio controls preload="none" className="w-full" aria-label={t("mus.escuchar", { nombre: p.nombre })} src={`/api/marca/musica/${p.id}/audio`} />
              {confirmar === p.id && (
                <div role="group" aria-label={t("mus.borrar")} className="aviso-caja flex flex-col gap-2">
                  <span className="[overflow-wrap:anywhere]">{t("mus.borrar_pregunta", { nombre: p.nombre })}</span>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn btn-peligro btn-peq" disabled={borrando !== null} onClick={() => void borrar(p)}>
                      {borrando === p.id ? t("mus.borrando") : t("mus.borrar_si")}
                    </button>
                    <button type="button" className="btn btn-borde btn-peq" disabled={borrando !== null} onClick={() => setConfirmar(null)}>
                      {t("mus.borrar_no")}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <form className="mt-4 flex flex-col gap-3" onSubmit={(e) => void subir(e)}>
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className={ET}>{t("mus.archivo")}</span>
          <input ref={entrada} type="file" accept={ACEPTA_MUSICA} className="min-w-0 max-w-full" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
        </label>
        <div>
          <button type="submit" className="btn btn-primario" disabled={!archivo || subiendo}>
            <Upload />
            {subiendo ? t("mus.subiendo") : t("mus.subir")}
          </button>
        </div>
      </form>
      {fallo && <p role="alert" className="aviso-caja mt-3 [overflow-wrap:anywhere]">{fallo}</p>}
      {hecho && <p role="status" className="aviso-caja info mt-3 [overflow-wrap:anywhere]">{hecho}</p>}
    </div>
  );
}
