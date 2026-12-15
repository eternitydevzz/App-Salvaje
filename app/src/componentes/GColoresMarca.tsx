"use client";
// «Colores de la marca» en Marca (diseño 2026-12-13 estilo-desde-enlace §7): los cuatro colores de reelkit y la letra, en
// GET/PUT /api/marca/branding. Al editar se ponen encima de cualquier estilo; «Usar los de cada estilo» los quita.
import { useEffect, useState } from "react";
import { ImageIcon, Palette, RotateCcw, Save, Sparkles } from "lucide-react";
import { llamar } from "@/lib/llamar";
import { traducirError } from "@/lib/errores-ui";
import { colorValido } from "@/lib/estilo-enlace-ui";
import { FUENTES } from "@/lib/replica";
import type { ClaveTexto } from "@/i18n/textos";
import { AvisoFallo } from "./Estados";
import { Esqueleto } from "./Logs";
import { useCarga } from "./useCarga";
import { EVENTO_MARCA_CAMBIADA } from "./GProgresoMarca";
import { useIdioma } from "./Idioma";

interface Branding {
  accent: string;
  good: string;
  bad: string;
  ink: string;
  letra?: string | null;
}
const COLORES = ["accent", "good", "bad", "ink"] as const;
/** Los del estilo de serie, para empezar a elegir. */
const DE_SERIE: Branding = { accent: "#1F7AF5", good: "#16A34A", bad: "#E5322D", ink: "#111111", letra: "" };
/** Los de Maestria (lib/colores-logo.ts, BRANDING_MAESTRIA): el azul de su estilo y el marino de su logo. */
const MAESTRIA: Branding = { accent: "#1F7AF5", good: "#16A34A", bad: "#E5322D", ink: "#001F56", letra: "" };
const ET = "text-[12px] font-semibold text-[var(--texto-2)]";

export function GColoresMarca() {
  const { t, idioma } = useIdioma();
  const carga = useCarga<{ branding: Branding | null }>("/api/marca/branding");
  const [f, setF] = useState<Branding>(DE_SERIE);
  const [tiene, setTiene] = useState(false);
  const [ocupado, setOcupado] = useState<"guardar" | "quitar" | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [hecho, setHecho] = useState<string | null>(null);
  const [sacando, setSacando] = useState(false);

  /** Cambiar de marca fácil: rellena el formulario (no guarda) con los colores de Maestria o los sacados del logo. */
  function rellenar(b: Branding, aviso: ClaveTexto) {
    setF({ ...b, letra: b.letra ?? "" });
    setFallo(null);
    setHecho(t(aviso));
  }

  async function sacarDelLogo() {
    setSacando(true);
    setFallo(null);
    setHecho(null);
    const r = await llamar<{ sugerido: Branding }>("/api/marca/branding/desde-logo", { metodo: "POST", cuerpo: {} });
    setSacando(false);
    if (r.error) return setFallo(r.error.codigo === "error_red" ? t("app.error_red") : traducirError(r.error, idioma).mensaje);
    rellenar(r.datos.sugerido, "brand.del_logo_hecho");
  }

  useEffect(() => {
    if (carga.carga.cargando || carga.carga.fallo) return;
    const b = carga.carga.datos.branding;
    setTiene(!!b);
    setF(b ? { ...b, letra: b.letra ?? "" } : DE_SERIE);
  }, [carga.carga]);

  async function enviar(branding: Branding | null, accion: "guardar" | "quitar") {
    setFallo(null);
    setHecho(null);
    setOcupado(accion);
    const r = await llamar<{ branding: Branding | null }>("/api/marca/branding", { metodo: "PUT", cuerpo: { branding } });
    setOcupado(null);
    if (r.error) return setFallo(r.error.codigo === "error_red" ? t("app.error_red") : traducirError(r.error, idioma).mensaje);
    setTiene(!!r.datos.branding);
    if (!r.datos.branding) setF(DE_SERIE);
    setHecho(t(accion === "guardar" ? "brand.guardado" : "brand.quitado"));
    window.dispatchEvent(new Event(EVENTO_MARCA_CAMBIADA));
  }

  const validos = COLORES.every((c) => colorValido(f[c]));
  return (
    <div id="marca-colores" className="vidrio tarjeta scroll-mt-4" data-colores-marca>
      <h2 className="titulo-seccion flex items-center gap-2"><Palette aria-hidden="true" />{t("brand.titulo")}</h2>
      <p className="sub mt-2">{t("brand.sub")}</p>
      {carga.carga.cargando ? (
        <div className="mt-3"><Esqueleto filas={2} alto="h-12" /></div>
      ) : carga.carga.fallo ? (
        <AvisoFallo tipo={carga.carga.fallo} reintentar={carga.recargar} />
      ) : (
        <form className="mt-3 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void enviar({ ...f, letra: f.letra?.trim() || null }, "guardar"); }}>
          {!tiene && <p className="sub">{t("brand.sin")}</p>}
          <div className="flex flex-wrap gap-2" data-branding-atajos>
            <button type="button" className="btn btn-borde" disabled={ocupado !== null || sacando} onClick={() => rellenar(MAESTRIA, "brand.maestria_hecho")}>
              <Sparkles aria-hidden="true" />
              {t("brand.maestria")}
            </button>
            <button type="button" className="btn btn-borde" disabled={ocupado !== null || sacando} onClick={() => void sacarDelLogo()}>
              <ImageIcon aria-hidden="true" />
              {sacando ? t("brand.del_logo_sacando") : t("brand.del_logo")}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {COLORES.map((c) => (
              <label key={c} className="flex min-w-0 flex-col gap-1.5">
                <span className={ET}>{t(`brand.${c}` as ClaveTexto)}</span>
                <span className="flex items-center gap-2">
                  <input type="color" value={colorValido(f[c]) ? f[c] : "#000000"} onChange={(e) => setF({ ...f, [c]: e.target.value.toUpperCase() })} className="!h-10 !w-12 flex-none cursor-pointer !p-1" aria-label={t(`brand.${c}` as ClaveTexto)} />
                  <input value={f[c]} onChange={(e) => setF({ ...f, [c]: e.target.value.trim() })} className="!w-auto min-w-0 flex-1 font-mono" aria-label={`${t(`brand.${c}` as ClaveTexto)} (#rrggbb)`} aria-invalid={!colorValido(f[c]) || undefined} />
                </span>
              </label>
            ))}
          </div>
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className={ET}>{t("brand.letra")}</span>
            <select value={f.letra ?? ""} onChange={(e) => setF({ ...f, letra: e.target.value })} className="max-w-full" aria-describedby="brand-letra-ayuda">
              <option value="">{t("brand.letra_estilo")}</option>
              {FUENTES.map((x) => (
                <option key={x} value={x}>{x}</option>
              ))}
            </select>
            <span id="brand-letra-ayuda" className="sub">{t("brand.letra_ayuda")}</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn btn-primario" disabled={!validos || ocupado !== null}>
              <Save aria-hidden="true" />
              {ocupado === "guardar" ? t("brand.guardando") : t("brand.guardar")}
            </button>
            {tiene && (
              <button type="button" className="btn btn-borde" disabled={ocupado !== null} onClick={() => void enviar(null, "quitar")}>
                <RotateCcw aria-hidden="true" />
                {t("brand.quitar")}
              </button>
            )}
          </div>
          {fallo && <p role="alert" className="aviso-caja [overflow-wrap:anywhere]">{fallo}</p>}
          {hecho && <p role="status" className="aviso-caja info">{hecho}</p>}
        </form>
      )}
    </div>
  );
}
