"use client";
// F5b · Pagos por clipper y mes (V2-FR-043, V.pagos de la maqueta). Vistas ganadas en el mes × tarifa del mes. El clipper
// ve solo su fila (lo decide la RLS del central); superadmin y admin cierran un mes acabado y marcan lo pagado.
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Eye, Lock, Wallet, BadgeDollarSign } from "lucide-react";
import type { DatosPagos, FilaPago } from "@/lib/central/pagos";
import { llamar } from "@/lib/llamar";
import { dinero, mesesRecientes, nombreMes, numero } from "@/lib/pagos-ui";
import { Kpi } from "./CMetricas";
import { AvisoFallo } from "./Estados";
import { Esqueleto } from "./Logs";
import { useIdioma } from "./Idioma";

const CHIP: Record<FilaPago["estado"], string> = { abierto: "gris", cerrado: "aviso", pagado: "ok" };

export interface PropsPagMes {
  datos: DatosPagos;
  meses: string[];
  alCambiarMes: (mes: string) => void;
  alCerrar: () => void;
  alMarcar: (fila: FilaPago) => void;
  ocupado: boolean;
}

export function PagMesVista({ datos, meses, alCambiarMes, alCerrar, alMarcar, ocupado }: PropsPagMes) {
  const { t, idioma } = useIdioma();
  const [confirmar, setConfirmar] = useState(false);
  const titulo = nombreMes(datos.mes, idioma);
  const soloMia = !datos.puede_marcar && datos.filas.length <= 1;
  return (
    <>
      <div className="rejilla g3">
        <Kpi icono={Eye} rotulo={t("v2.f5b.kpi_vistas")} valor={numero(datos.total_vistas, idioma)} nota={t(datos.trials_cuentan ? "v2.f5b.kpi_vistas_feed_trials" : "v2.f5b.kpi_vistas_feed")} />
        <Kpi
          icono={Wallet}
          rotulo={t(soloMia ? "v2.f5b.kpi_total_mio" : "v2.f5b.kpi_total")}
          valor={dinero(datos.total_importe, idioma)}
          nota={t(datos.cerrado ? "v2.f5b.kpi_total_nota_cerrado" : "v2.f5b.kpi_total_nota_abierto")}
        />
        <Kpi
          icono={BadgeDollarSign}
          rotulo={t("v2.f5b.kpi_tarifa")}
          valor={t("v2.f5b.tarifa_valor", { dinero: dinero(datos.tarifa, idioma) })}
          nota={t(datos.cerrado ? "v2.f5b.tarifa_nota_cerrado" : "v2.f5b.tarifa_nota_abierto")}
        />
      </div>
      <div className="vidrio tarjeta">
        <div className="fila flex-wrap">
          <h2 className="text-base font-bold">{titulo}</h2>
          <span className="sp" />
          {datos.puede_cerrar && !confirmar && (
            <button type="button" className="btn btn-borde btn-peq" disabled={ocupado} onClick={() => setConfirmar(true)}><Lock aria-hidden="true" className="i14" />{t("v2.f5b.cerrar_mes")}</button>
          )}
          <select className="!w-auto" aria-label={t("v2.f5b.mes")} value={datos.mes} onChange={(e) => alCambiarMes(e.target.value)}>
            {meses.map((m) => (
              <option key={m} value={m}>{nombreMes(m, idioma)}</option>
            ))}
          </select>
        </div>
        {confirmar && (
          <div role="alertdialog" aria-labelledby="pag-cerrar-txt" className="aviso-caja mt-3 flex flex-col gap-2">
            <p id="pag-cerrar-txt">{t("v2.f5b.cerrar_confirmar", { mes: titulo })}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-primario btn-peq" disabled={ocupado} onClick={() => { setConfirmar(false); alCerrar(); }}>{t("v2.f5b.cerrar_si")}</button>
              <button type="button" className="btn btn-borde btn-peq" onClick={() => setConfirmar(false)}>{t("v2.f5b.cancelar")}</button>
            </div>
          </div>
        )}
        {datos.filas.length === 0 ? (
          <p className="sub mt-3">{t("v2.f5b.vacio")}</p>
        ) : (
          <div className="mt-2.5 overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th scope="col">{t("v2.f5b.col_clipper")}</th>
                  <th scope="col">{t("v2.f5b.col_clips")}</th>
                  <th scope="col">{t("v2.f5b.col_vistas")}</th>
                  <th scope="col">{t("v2.f5b.col_cobrar")}</th>
                  <th scope="col">{t("v2.f5b.col_estado")}</th>
                </tr>
              </thead>
              <tbody>
                {datos.filas.map((f) => (
                  <tr key={f.id}>
                    <td><b className="[overflow-wrap:anywhere]">{f.nombre}</b></td>
                    <td>{numero(f.publicaciones, idioma)}</td>
                    <td>{numero(f.vistas, idioma)}</td>
                    <td><b>{dinero(f.importe, idioma)}</b></td>
                    <td>
                      <span className="flex flex-wrap items-center gap-2">
                        <span className={`chip ${CHIP[f.estado]}`}>{t(`v2.f5b.estado_${f.estado}`)}</span>
                        {datos.puede_marcar && f.estado === "cerrado" && (
                          <button type="button" className="btn btn-borde btn-peq" disabled={ocupado} aria-label={t("v2.f5b.marcar_pagado_de", { nombre: f.nombre })} onClick={() => alMarcar(f)}>
                            <CheckCircle2 aria-hidden="true" className="i14" />{t("v2.f5b.marcar_pagado")}
                          </button>
                        )}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

type Estado = { cargando: true } | { cargando: false; datos: DatosPagos } | { cargando: false; fallo: "sin_sesion" | "red" | "solo_central"; mensaje?: string };

export function PagMes() {
  const { t } = useIdioma();
  const [meses] = useState(() => mesesRecientes(new Date(), 12));
  const [mes, setMes] = useState(meses[0]);
  const [estado, setEstado] = useState<Estado>({ cargando: true });
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "mal"; texto: string } | null>(null);
  const turno = useRef(0);

  const cargar = useCallback(async () => {
    const mio = ++turno.current;
    const r = await llamar<DatosPagos>(`/api/central/pagos?mes=${mes.slice(0, 7)}`);
    if (mio !== turno.current) return;
    if (r.error) {
      const fallo = r.estado === 401 ? "sin_sesion" : r.error.codigo === "sin_central" ? "solo_central" : "red";
      return setEstado({ cargando: false, fallo, mensaje: r.error.mensaje });
    }
    setEstado({ cargando: false, datos: r.datos });
  }, [mes]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function accion(cuerpo: Record<string, unknown>, ok: string) {
    setOcupado(true);
    setAviso(null);
    const r = await llamar("/api/central/pagos", { metodo: "POST", cuerpo });
    setOcupado(false);
    setAviso(r.error ? { tipo: "mal", texto: r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje } : { tipo: "ok", texto: ok });
    await cargar();
  }

  return (
    <section className="entra flex flex-col gap-4" aria-labelledby="titulo-pantalla">
      <div>
        <h1 id="titulo-pantalla" className="sr-only">{t("v2.nav.pagos")}</h1>
        <p className="sub">{t("v2.f5b.pagos_sub")}</p>
      </div>
      {aviso && <p role={aviso.tipo === "mal" ? "alert" : "status"} className={`aviso-caja ${aviso.tipo === "ok" ? "info" : ""} [overflow-wrap:anywhere]`}>{aviso.texto}</p>}
      {estado.cargando ? (
        <Esqueleto filas={4} />
      ) : "fallo" in estado ? (
        estado.fallo === "solo_central" ? <p className="sub">{t("v2.f5b.solo_central")}</p> : estado.fallo === "red" && estado.mensaje ? <p role="alert" className="aviso-caja">{estado.mensaje}</p> : <AvisoFallo tipo={estado.fallo} reintentar={() => void cargar()} />
      ) : (
        <PagMesVista
          datos={estado.datos}
          meses={meses}
          ocupado={ocupado}
          alCambiarMes={(m) => { setEstado({ cargando: true }); setMes(m); }}
          alCerrar={() => void accion({ accion: "cerrar", mes: estado.datos.mes }, t("v2.f5b.cerrado_ok"))}
          alMarcar={(f) => void accion({ accion: "pagado", id: f.id }, t("v2.f5b.pagado_ok"))}
        />
      )}
    </section>
  );
}
