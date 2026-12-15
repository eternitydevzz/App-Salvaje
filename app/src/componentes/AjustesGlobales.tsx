"use client";
// F5b · «Ajustes globales» (V2-FR-044, V.ajustes de la maqueta): tarifa, «pegando», metas diarias, ubicación y si cuentan
// los Trial Reels. Solo para el superadmin en modo central (puede(rol, "ajustes_globales")); la RLS del central lo repite.
// En modo local o con otro rol no pinta nada: GAjustes sigue como en la v1.
import { useEffect, useState } from "react";
import { Globe2, Save } from "lucide-react";
import { llamar } from "@/lib/llamar";
import { puede } from "@/lib/permisos";
import { ROLES, type Rol } from "@/lib/central/tipos";
import { validarAjustesGlobales, type AjustesGlobales as Ajustes, type CampoAjuste } from "@/lib/pagos-ui";
import type { ClaveTexto } from "@/i18n/textos";
import { useIdioma } from "./Idioma";

const ET = "text-[12px] font-semibold text-[var(--texto-2)]";

const ETIQUETA: Record<CampoAjuste, ClaveTexto> = {
  tarifa_por_mil: "v2.f5b.ag_tarifa",
  umbral_pegando: "v2.f5b.ag_umbral",
  meta_clips_dia: "v2.f5b.ag_meta_clips",
  meta_trials_dia: "v2.f5b.ag_meta_trials",
  ubicacion_modo: "v2.f5b.ag_ubicacion",
  trials_cuentan_pago: "v2.f5b.ag_trials",
};

/** `alGuardar` devuelve null si fue bien o el texto del error. */
export function AjustesGlobalesVista({ ajustes, puedeEditar, alGuardar }: { ajustes: Ajustes; puedeEditar: boolean; alGuardar: (v: Ajustes) => Promise<string | null> }) {
  const { t, idioma } = useIdioma();
  const [f, setF] = useState(() => ({
    tarifa_por_mil: ajustes.tarifa_por_mil.toLocaleString(idioma === "en" ? "en-US" : "es-ES", { minimumFractionDigits: 2, useGrouping: false }),
    umbral_pegando: String(ajustes.umbral_pegando),
    meta_clips_dia: String(ajustes.meta_clips_dia),
    meta_trials_dia: String(ajustes.meta_trials_dia),
    ubicacion_modo: ajustes.ubicacion_modo as string,
    trials_cuentan_pago: ajustes.trials_cuentan_pago ? "si" : "no",
  }));
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  if (!puedeEditar) return null;

  const poner = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setAviso(null);
    const v = validarAjustesGlobales({ ...f, trials_cuentan_pago: f.trials_cuentan_pago === "si" });
    if (!v.ok) return setAviso({ ok: false, texto: t("v2.f5b.ag_mal", { campo: t(ETIQUETA[v.campo]) }) });
    setGuardando(true);
    const fallo = await alGuardar(v.valores);
    setGuardando(false);
    setAviso(fallo ? { ok: false, texto: fallo } : { ok: true, texto: t("v2.f5b.ag_guardado") });
  }

  const campo = (k: "tarifa_por_mil" | "umbral_pegando" | "meta_clips_dia" | "meta_trials_dia", modo: "decimal" | "numeric") => (
    <label className="flex flex-col gap-1.5">
      <span className={ET}>{t(ETIQUETA[k])}</span>
      <input value={f[k]} onChange={poner(k)} inputMode={modo} autoComplete="off" maxLength={12} />
    </label>
  );

  return (
    <div className="vidrio tarjeta" data-ajustes-globales>
      <h2 className="flex items-center gap-2 text-base font-bold"><Globe2 />{t("v2.f5b.ag_titulo")}</h2>
      <p className="sub mb-3 mt-1">{t("v2.f5b.ag_sub")}</p>
      <form className="flex flex-col gap-3" onSubmit={(e) => void guardar(e)}>
        <div className="rejilla g2 !gap-3">
          {campo("tarifa_por_mil", "decimal")}
          {campo("umbral_pegando", "numeric")}
          {campo("meta_clips_dia", "numeric")}
          {campo("meta_trials_dia", "numeric")}
        </div>
        <label className="flex flex-col gap-1.5">
          <span className={ET}>{t("v2.f5b.ag_ubicacion")}</span>
          <select value={f.ubicacion_modo} onChange={poner("ubicacion_modo")}>
            <option value="por_cuenta">{t("v2.f5b.ag_ubicacion_por_cuenta")}</option>
            <option value="global">{t("v2.f5b.ag_ubicacion_global")}</option>
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={ET}>{t("v2.f5b.ag_trials")}</span>
          <select value={f.trials_cuentan_pago} onChange={poner("trials_cuentan_pago")}>
            <option value="si">{t("v2.f5b.ag_si")}</option>
            <option value="no">{t("v2.f5b.ag_no")}</option>
          </select>
        </label>
        <div className="fila">
          <span className="sp" />
          <button type="submit" className="btn btn-primario" disabled={guardando}><Save />{guardando ? t("v2.f5b.ag_guardando") : t("v2.f5b.ag_guardar")}</button>
        </div>
        {aviso && <p role={aviso.ok ? "status" : "alert"} className={`aviso-caja ${aviso.ok ? "info" : ""} [overflow-wrap:anywhere]`}>{aviso.texto}</p>}
      </form>
    </div>
  );
}

/** Sección de GAjustes: pregunta al central si hay sesión central; si no (modo local, sin red, otro rol), nada. */
export function AjustesGlobales() {
  const { t } = useIdioma();
  const [datos, setDatos] = useState<{ ajustes: Ajustes; puede_editar: boolean } | null>(null);
  useEffect(() => {
    let vivo = true;
    void (async () => {
      const s = await llamar<{ modo?: string; rol?: string | null }>("/api/sesion");
      if (!vivo || s.error || s.datos.modo !== "central" || !puede(ROLES.includes(s.datos.rol as Rol) ? (s.datos.rol as Rol) : null, "ajustes_globales")) return;
      const r = await llamar<{ ajustes: Ajustes; puede_editar: boolean }>("/api/central/ajustes-globales");
      if (vivo && !r.error) setDatos(r.datos);
    })();
    return () => {
      vivo = false;
    };
  }, []);
  if (!datos) return null;
  return (
    <AjustesGlobalesVista
      ajustes={datos.ajustes}
      puedeEditar={datos.puede_editar}
      alGuardar={async (v) => {
        const r = await llamar<{ ajustes: Ajustes }>("/api/central/ajustes-globales", { metodo: "PUT", cuerpo: v });
        if (r.error) return r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje;
        return null;
      }}
    />
  );
}
