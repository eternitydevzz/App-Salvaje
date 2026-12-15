"use client";
// Pantalla Cuentas (A1): las cuentas propias de Instagram que publican por Zernio. Lista y alta (GET/POST /api/cuentas).
// B2 (regla 20): ubicación de la marca, ubicación propia de cada cuenta y alta de ubicaciones.
import { useState } from "react";
import { llamar } from "@/lib/llamar";
import { cuerpoCuenta, cuerpoUbicacion, textoUbicacion, ubicacionElegida, type CamposUbicacion } from "@/lib/cuentas-ui";
import { UsuarioPartible } from "@/lib/cortes-usuario";
import { MapPin, Plug, Plus } from "lucide-react";
import { AvisoFallo } from "./Estados";
import { Esqueleto } from "./Logs";
import { useCarga } from "./useCarga";
import { useIdioma } from "./Idioma";

interface Cuenta { id: string; red: "instagram"; usuario: string; zernio_cuenta_id: string | null; estado: "activa" | "pausada" | "desconectada"; ubicacion_id: string | null }
interface Ubicacion { id: string; ciudad: string; estado: string | null; pais: string; codigo: string | null; latitud: number; longitud: number }

/** Etiqueta de campo como `label.et` de la maqueta (12 px, seminegrita, texto-2). */
const ET = "text-[12px] font-semibold text-[var(--texto-2)]";

const CAMPOS_VACIOS: CamposUbicacion = { ciudad: "", estado: "", pais: "", codigo: "", latitud: "", longitud: "" };

export function ACuentas() {
  const { t } = useIdioma();
  const cuentas = useCarga<{ cuentas: Cuenta[] }>("/api/cuentas");
  const [usuario, setUsuario] = useState("");
  const [zernio, setZernio] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [hecha, setHecha] = useState<string | null>(null);
  const ubicaciones = useCarga<{ ubicaciones: Ubicacion[] }>("/api/ubicaciones");
  const marca = useCarga<{ ubicacion_defecto_id: string | null }>("/api/marca");
  const [campos, setCampos] = useState<CamposUbicacion>(CAMPOS_VACIOS);
  const [guardandoUbi, setGuardandoUbi] = useState(false);

  const mensaje = (r: { error: { codigo: string; mensaje: string } }) => (r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);

  async function crearUbicacion(e: React.FormEvent) {
    e.preventDefault();
    setFallo(null);
    setHecha(null);
    const cuerpo = cuerpoUbicacion(campos);
    if (!cuerpo) return setFallo(t("a.cue_ubi_numeros"));
    setGuardandoUbi(true);
    const r = await llamar<{ ubicacion: Ubicacion }>("/api/ubicaciones", { metodo: "POST", cuerpo });
    setGuardandoUbi(false);
    if (r.error) return setFallo(mensaje(r));
    setHecha(t("a.cue_ubi_hecha", { nombre: textoUbicacion(r.datos.ubicacion) }));
    setCampos(CAMPOS_VACIOS);
    ubicaciones.recargar();
  }

  async function elegirDeMarca(valor: string) {
    setFallo(null);
    setHecha(null);
    const r = await llamar("/api/marca", { metodo: "PUT", cuerpo: { ubicacion_defecto_id: ubicacionElegida(valor) } });
    if (r.error) return setFallo(mensaje(r));
    marca.recargar();
  }

  async function elegirDeCuenta(id: string, valor: string) {
    setFallo(null);
    setHecha(null);
    const r = await llamar(`/api/cuentas/${id}`, { metodo: "PUT", cuerpo: { ubicacion_id: ubicacionElegida(valor) } });
    if (r.error) return setFallo(mensaje(r));
    cuentas.recargar();
  }

  async function anadir(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setFallo(null);
    setHecha(null);
    const r = await llamar<{ cuenta: Cuenta }>("/api/cuentas", { metodo: "POST", cuerpo: cuerpoCuenta(usuario, zernio) });
    setGuardando(false);
    if (r.error) return setFallo(r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
    setHecha(t("a.cue_hecha", { usuario: r.datos.cuenta.usuario }));
    setUsuario("");
    setZernio("");
    cuentas.recargar();
  }

  const lista: Cuenta[] = cuentas.carga.cargando ? [] : (cuentas.carga.datos?.cuentas ?? []);
  const ubis: Ubicacion[] = ubicaciones.carga.cargando ? [] : (ubicaciones.carga.datos?.ubicaciones ?? []);
  const deMarca = marca.carga.cargando ? null : (marca.carga.datos?.ubicacion_defecto_id ?? null);
  const opciones = ubis.map((u) => <option key={u.id} value={u.id}>{textoUbicacion(u)}</option>);
  const campo = (clave: keyof CamposUbicacion, max: number, extra: { required?: boolean; inputMode?: "decimal"; placeholder?: string } = {}) => (
    <label className="flex flex-col gap-1.5">
      <span className={ET}>{t(`a.cue_ubi_${clave}`)}</span>
      <input value={campos[clave]} onChange={(e) => setCampos({ ...campos, [clave]: e.target.value })} maxLength={max} autoComplete="off" {...extra} />
    </label>
  );

  return (
    <section className="entra flex flex-col gap-4" aria-labelledby="titulo-pantalla">
      <div>
        {/* El título se ve en la cabecera azul: aquí solo para lectores de pantalla. */}
        <h1 id="titulo-pantalla" className="sr-only">{t("a.cue_titulo")}</h1>
        <p className="sub">{t("a.cue_sub")}</p>
      </div>

      <div className="vidrio tarjeta">
        <h2 className="mb-2 text-base font-bold">{t("a.cue_lista")}</h2>
        {cuentas.carga.cargando ? (
          <Esqueleto filas={2} />
        ) : cuentas.carga.fallo ? (
          <AvisoFallo tipo={cuentas.carga.fallo} reintentar={cuentas.recargar} />
        ) : lista.length === 0 ? (
          <p className="vacio">{t("a.cue_vacio")}</p>
        ) : (
          <>
          {/* Móvil (375 px): una fila por cuenta, apilada, en lugar de la tabla. */}
          <ul className="flex flex-col sm:hidden">
            {lista.map((c) => (
              <li key={c.id} className="flex flex-col gap-2 border-b border-[var(--borde)] py-3 last:border-b-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="red ig flex-none" role="img" aria-label="Instagram" title="Instagram">IG</span>
                  <b className="min-w-0 flex-1 [overflow-wrap:break-word]">@<UsuarioPartible usuario={c.usuario} /></b>
                  <span className={`chip ${c.estado === "activa" ? "ok" : "aviso"}`}>{t(`a.cue_estado_${c.estado}`)}</span>
                </div>
                {c.zernio_cuenta_id ? (
                  <span className="sub [overflow-wrap:anywhere]">Zernio: <span className="clave">{c.zernio_cuenta_id}</span></span>
                ) : (
                  <span><span className="chip aviso !whitespace-normal">{t("a.cue_sin_zernio")}</span></span>
                )}
                <label className="flex flex-col gap-1.5">
                  <span className={ET}>{t("a.cue_ubi_de_cuenta", { usuario: c.usuario })}</span>
                  <select value={c.ubicacion_id ?? ""} onChange={(e) => void elegirDeCuenta(c.id, e.target.value)} className="max-w-full">
                    <option value="">{t("a.cue_ubi_usar_marca")}</option>
                    {opciones}
                  </select>
                </label>
              </li>
            ))}
          </ul>
          <div className="relative hidden overflow-x-auto sm:block">
            <table>
              <thead>
                <tr>
                  <th scope="col">{t("f5.cue_col_cuenta")}</th>
                  <th scope="col">Zernio</th>
                  <th scope="col">{t("f5.cue_col_ubicacion")}</th>
                  <th scope="col">{t("f5.cue_col_estado")}</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((c) => (
                  <tr key={c.id}>
                    {/* Entre 640 y 1024 px la caja mide 574–702 px: el usuario (hasta 30 letras; baja tras «.» y «_») y el aviso sin Zernio se
                        parten en vez de empujar la ubicación y el estado fuera de la vista. */}
                    <td>
                      <span className="flex items-center gap-2">
                        <span className="red ig flex-none" role="img" aria-label="Instagram" title="Instagram">IG</span>
                        <b className="min-w-0 [overflow-wrap:break-word]">@<UsuarioPartible usuario={c.usuario} /></b>
                      </span>
                    </td>
                    <td>
                      {c.zernio_cuenta_id ? (
                        <span className="clave [overflow-wrap:anywhere]">{c.zernio_cuenta_id}</span>
                      ) : (
                        <span className="chip aviso !whitespace-normal">{t("a.cue_sin_zernio")}</span>
                      )}
                    </td>
                    <td className="min-w-[200px]">
                      <label className="block">
                        <span className="sr-only">{t("a.cue_ubi_de_cuenta", { usuario: c.usuario })}</span>
                        <select value={c.ubicacion_id ?? ""} onChange={(e) => void elegirDeCuenta(c.id, e.target.value)} className="max-w-full !py-2">
                          <option value="">{t("a.cue_ubi_usar_marca")}</option>
                          {opciones}
                        </select>
                      </label>
                    </td>
                    <td><span className={`chip ${c.estado === "activa" ? "ok" : "aviso"}`}>{t(`a.cue_estado_${c.estado}`)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      <div className="vidrio tarjeta">
        <h2 className="mb-1 flex items-center gap-2 text-base font-bold"><Plug />{t("a.cue_anadir")}</h2>
        <form className="flex flex-col gap-3" onSubmit={(e) => void anadir(e)}>
          <div className="rejilla g2 !gap-3">
            <label className="flex flex-col gap-1.5">
              <span className={ET}>{t("a.cue_usuario")}</span>
              <input value={usuario} onChange={(e) => setUsuario(e.target.value)} required maxLength={31} autoComplete="off" spellCheck={false} placeholder={t("a.cue_usuario_ejemplo")} aria-describedby="ayuda-usuario" />
              <span id="ayuda-usuario" className="sub">{t("a.cue_usuario_ayuda")}</span>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={ET}>{t("a.cue_zernio")}</span>
              <input value={zernio} onChange={(e) => setZernio(e.target.value)} maxLength={100} autoComplete="off" spellCheck={false} aria-describedby="ayuda-zernio" />
              <span id="ayuda-zernio" className="sub">{t("a.cue_zernio_ayuda")}</span>
            </label>
          </div>
          <div className="fila">
            <span className="sp" />
            <button type="submit" className="btn btn-primario" disabled={guardando || !usuario.trim()}><Plus />{guardando ? t("a.cue_guardando") : t("a.cue_boton")}</button>
          </div>
        </form>
      </div>

      <div className="vidrio tarjeta">
        <h2 className="mb-1 flex items-center gap-2 text-base font-bold"><MapPin />{t("a.cue_ubi_titulo")}</h2>
        <p className="sub mb-3">{t("a.cue_ubi_sub")}</p>
        {!ubicaciones.carga.cargando && ubicaciones.carga.fallo ? (
          <AvisoFallo tipo={ubicaciones.carga.fallo} reintentar={ubicaciones.recargar} />
        ) : (
          <label className="mb-4 flex flex-col gap-1.5">
            <span className={ET}>{t("a.cue_ubi_marca")}</span>
            <select value={deMarca ?? ""} onChange={(e) => void elegirDeMarca(e.target.value)} className="max-w-full sm:max-w-md">
              <option value="">{t("a.cue_ubi_ninguna")}</option>
              {opciones}
            </select>
            {ubis.length === 0 && !ubicaciones.carga.cargando && <span className="sub">{t("a.cue_ubi_vacio")}</span>}
          </label>
        )}
        <div className="border-t border-[var(--borde)] pt-4">
          <h3 className="titulo-seccion mb-3">{t("a.cue_ubi_anadir")}</h3>
          <form className="grid grid-cols-1 gap-3 sm:grid-cols-2" onSubmit={(e) => void crearUbicacion(e)}>
            {campo("ciudad", 80, { required: true })}
            {campo("estado", 80)}
            {campo("pais", 80, { required: true })}
            {campo("codigo", 20)}
            {campo("latitud", 20, { required: true, inputMode: "decimal", placeholder: "20.6597" })}
            {campo("longitud", 20, { required: true, inputMode: "decimal", placeholder: "-105.2253" })}
            <p className="sub sm:col-span-2">{t("a.cue_ubi_ayuda")}</p>
            <div className="fila sm:col-span-2">
              <span className="sp" />
              <button type="submit" className="btn btn-primario" disabled={guardandoUbi || !campos.ciudad.trim() || !campos.pais.trim()}>
                <MapPin />
                {guardandoUbi ? t("a.cue_guardando") : t("a.cue_ubi_boton")}
              </button>
            </div>
          </form>
        </div>
      </div>

      {fallo && <p role="alert" className="aviso-caja [overflow-wrap:anywhere]">{fallo}</p>}
      {hecha && <p role="status" className="aviso-caja info">{hecha}</p>}
    </section>
  );
}
