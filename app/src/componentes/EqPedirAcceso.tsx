"use client";
// F2 · «Pide acceso» (pantalla de entrar de docs/maqueta-v2.html): solo en modo central. Crea la cuenta en el central
// (pendiente) y la solicitud; la persona no entra hasta que un administrador la aprueba con un rol.
import { useEffect, useState } from "react";
import { Send, UserPlus } from "lucide-react";
import { llamar } from "@/lib/llamar";
import { useIdioma } from "./Idioma";
import { VentanaF2 } from "./EqInvitar";

export function FormPedirAcceso({ alCancelar }: { alCancelar: () => void }) {
  const { t } = useIdioma();
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hecho, setHecho] = useState<"pendiente" | "activa" | null>(null);
  if (hecho) {
    return (
      <>
        <p role="status" className="aviso-caja info mt-3">{hecho === "activa" ? t("v2.f2.pide_activa") : t("v2.f2.pide_enviada")}</p>
        <div className="fila mt-[18px]">
          <span className="sp" />
          <button type="button" className="btn btn-primario" onClick={alCancelar}>{t("v2.f2.cerrar")}</button>
        </div>
      </>
    );
  }
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setEnviando(true);
        setError(null);
        const r = await llamar<{ estado: "pendiente" | "activa" }>("/api/central/solicitudes", { metodo: "POST", cuerpo: { nombre, email, contrasena } });
        setEnviando(false);
        if (r.error) return setError(r.error.codigo === "error_red" ? t("app.error_red") : r.error.mensaje);
        setHecho(r.datos.estado);
      }}
    >
      <p className="sub mt-1">{t("v2.f2.pide_texto")}</p>
      <label className="et" htmlFor="f2-pide-nombre">{t("v2.f2.tu_nombre")}</label>
      <input id="f2-pide-nombre" required autoComplete="name" value={nombre} onChange={(e) => setNombre(e.target.value)} />
      <label className="et" htmlFor="f2-pide-email">{t("v2.f2.email")}</label>
      <input id="f2-pide-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <label className="et" htmlFor="f2-pide-contrasena">{t("v2.f2.contrasena")}</label>
      <input id="f2-pide-contrasena" type="password" required minLength={8} autoComplete="new-password" value={contrasena} onChange={(e) => setContrasena(e.target.value)} />
      {error && <p role="alert" className="aviso-caja mt-3">{error}</p>}
      <div className="fila mt-[18px]">
        <span className="sp" />
        <button type="button" className="btn btn-borde" onClick={alCancelar}>{t("v2.f2.cancelar")}</button>
        <button className="btn btn-primario" disabled={enviando}>
          <Send aria-hidden="true" />
          {enviando ? t("v2.f2.enviando") : t("v2.f2.enviar_solicitud")}
        </button>
      </div>
    </form>
  );
}

/** «¿Nuevo? Pide acceso» debajo de Entrar. Solo en modo central (GET /api/sesion dice modo: "central"); en local, nada. */
export function EnlacePideAcceso() {
  const { t } = useIdioma();
  const [central, setCentral] = useState(false);
  const [abierta, setAbierta] = useState(false);
  useEffect(() => {
    let vivo = true;
    void llamar<{ modo?: string }>("/api/sesion").then((r) => vivo && !r.error && setCentral(r.datos.modo === "central"));
    return () => {
      vivo = false;
    };
  }, []);
  if (!central) return null;
  return (
    <>
      <p className="sub mt-3.5 text-center">
        {t("v2.f2.nuevo_pregunta")}{" "}
        <button type="button" className="font-semibold text-[var(--primario)] underline-offset-2 hover:underline" onClick={() => setAbierta(true)}>
          {t("v2.f2.pide_acceso")}
        </button>
      </p>
      {abierta && (
        <VentanaF2 titulo={t("v2.f2.pide_titulo")} icono={UserPlus} alCerrar={() => setAbierta(false)}>
          <FormPedirAcceso alCancelar={() => setAbierta(false)} />
        </VentanaF2>
      )}
    </>
  );
}
