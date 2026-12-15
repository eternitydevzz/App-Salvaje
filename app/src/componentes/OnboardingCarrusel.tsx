"use client";
// Onboarding de la primera vez, estilo Carrusel Creator Pro: portada, una pregunta por pantalla, barra por bloques,
// sonido, teclas (1-N y Enter), confeti y resumen. Reutiliza los pasos del onboarding de siempre (cuenta, clave,
// conexiones, ubicación) y añade marca (nombre, color, cliente ideal, logo) y la cuenta de Instagram.
// shortcut: textos solo en español (sin i18n), pasar a textos.ts si se usa en inglés.
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Volume2, VolumeX } from "lucide-react";
import { llamar } from "@/lib/llamar";
import { Sfx, iniciarSonidos } from "@/lib/sfx";
import { confeti } from "@/lib/confeti";
import { ClaveRecuperacion, FormCuenta, FormRecuperar, PasoConexiones, PasoUbicacion } from "./Onboarding";

const BLOQUES = ["Tu cuenta", "Tu marca", "Conexiones", "Tus redes", "Ubicación"];
const PASOS = [
  { id: "cuenta", b: 0 }, { id: "clave", b: 0 },
  { id: "nombre", b: 1 }, { id: "color", b: 1 }, { id: "cliente", b: 1 }, { id: "logo", b: 1 },
  { id: "conexiones", b: 2 }, { id: "redes", b: 3 }, { id: "ubicacion", b: 4 },
] as const;
type IdPaso = (typeof PASOS)[number]["id"];
// Pasos con su propio botón de seguir (los del onboarding de siempre): sin «Siguiente» propio.
const CON_BOTON_PROPIO: IdPaso[] = ["cuenta", "clave", "conexiones", "ubicacion"];

const COLORES = [
  { v: "#F5B544", t: "Ámbar SALVAJE" }, { v: "#2F4F85", t: "Azul medianoche" }, { v: "#E5322D", t: "Rojo" },
  { v: "#10B981", t: "Verde" }, { v: "#7C3AED", t: "Morado" }, { v: "otro", t: "Otro color" },
];
// good, bad e ink: los de motores/reelkit/kit/examples/spec.template.json si la marca aún no tiene branding.
const BRANDING_BASE = { good: "#16A34A", bad: "#E5322D", ink: "#111111" };
const USUARIO_IG = /^[a-z0-9._]{1,30}$/;

type Branding = { accent: string; good: string; bad: string; ink: string; letra?: string };

export function OnboardingCarrusel() {
  const [paso, setPaso] = useState(-1); // -1 portada · 0..N-1 preguntas · N listo
  const [recuperar, setRecuperar] = useState(false);
  const [clave, setClave] = useState<string | null>(null);
  const [guardada, setGuardada] = useState(false);
  const [nombre, setNombre] = useState("");
  const [color, setColor] = useState("#F5B544");
  const [colorOtro, setColorOtro] = useState("#F5B544");
  const [cliente, setCliente] = useState("");
  const [logo, setLogo] = useState<File | null>(null);
  const [logoSubido, setLogoSubido] = useState(false);
  const [ig, setIg] = useState("");
  const [igGuardada, setIgGuardada] = useState<string | null>(null);
  const [branding, setBranding] = useState<Branding | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [mudo, setMudo] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);

  const id: IdPaso | null = paso >= 0 && paso < PASOS.length ? PASOS[paso].id : null;
  const irA = useCallback((p: IdPaso) => setPaso(PASOS.findIndex((x) => x.id === p)), []);

  useEffect(() => { iniciarSonidos(); setMudo(Sfx.enSilencio()); }, []);
  useEffect(() => { titulo.current?.focus(); }, [paso, recuperar]);
  useEffect(() => { if (paso === PASOS.length) confeti(); }, [paso]);

  // Con la sesión abierta se rellenan los datos que ya hubiera (por si se repite o se dejó a medias).
  const cargarDatos = useCallback(async () => {
    const [m, b, c] = await Promise.all([
      llamar<{ nombre: string | null; cliente_ideal: string | null; logo_ruta: string | null }>("/api/marca"),
      llamar<{ branding: Branding | null }>("/api/marca/branding"),
      llamar<{ cuentas: { red: string; usuario: string }[] }>("/api/cuentas"),
    ]);
    if (!m.error) { setNombre(m.datos.nombre ?? ""); setCliente(m.datos.cliente_ideal ?? ""); setLogoSubido(!!m.datos.logo_ruta); }
    if (!b.error && b.datos.branding) {
      setBranding(b.datos.branding);
      const a = b.datos.branding.accent.toUpperCase();
      if (COLORES.some((x) => x.v === a)) setColor(a); else { setColor("otro"); setColorOtro(a); }
    }
    if (!c.error) setIgGuardada(c.datos.cuentas.find((x) => x.red === "instagram")?.usuario ?? null);
  }, []);

  // Si ya hay sesión, la cuenta está hecha: se empieza por la marca.
  const [haySesion, setHaySesion] = useState(false);
  useEffect(() => {
    void llamar<{ sesion_abierta?: boolean }>("/api/sesion").then((r) => {
      if (!r.error && r.datos.sesion_abierta) { setHaySesion(true); void cargarDatos(); }
    });
  }, [cargarDatos]);

  // La clave de recuperación solo se enseña una vez: avisar antes de cerrar si no se marcó como guardada.
  useEffect(() => {
    if (id !== "clave" || guardada) return;
    const alSalir = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", alSalir);
    return () => window.removeEventListener("beforeunload", alSalir);
  }, [id, guardada]);

  function avanzar() { Sfx.advance(); setError(""); setPaso((p) => p + 1); }
  function atras() {
    if (paso <= 0) return;
    // No se vuelve a la cuenta ni a la clave: ya están hechas.
    const anterior = PASOS[paso - 1].id;
    if (anterior === "clave" || anterior === "cuenta") return;
    Sfx.click(); setError(""); setPaso(paso - 1);
  }

  async function guardarPaso(): Promise<boolean> {
    if (id === "nombre") {
      if (!nombre.trim()) return fallo("Escribe el nombre de tu marca.");
      const r = await llamar("/api/marca", { metodo: "PUT", cuerpo: { nombre: nombre.trim() } });
      return r.error ? fallo(r.error.mensaje) : true;
    }
    if (id === "color") {
      const accent = (color === "otro" ? colorOtro : color).toUpperCase();
      if (!/^#[0-9A-F]{6}$/.test(accent)) return fallo("Elige un color válido.");
      const nuevo = { ...BRANDING_BASE, ...(branding ?? {}), accent };
      const r = await llamar<{ branding: Branding }>("/api/marca/branding", { metodo: "PUT", cuerpo: { branding: nuevo } });
      if (r.error) return fallo(r.error.mensaje);
      setBranding(r.datos.branding);
      return true;
    }
    if (id === "cliente") {
      const r = await llamar("/api/marca", { metodo: "PUT", cuerpo: { cliente_ideal: cliente.trim() } });
      return r.error ? fallo(r.error.mensaje) : true;
    }
    if (id === "logo") {
      if (!logo) return true; // opcional
      const form = new FormData();
      form.append("archivo", logo);
      const r = await fetch("/api/marca/logo", { method: "POST", body: form }).catch(() => null);
      if (!r || !r.ok) {
        const j = r ? await r.json().catch(() => null) : null;
        return fallo(j?.error?.mensaje ?? "No se pudo subir el logo. Prueba con un PNG, JPEG o WebP de menos de 2 MB.");
      }
      setLogoSubido(true);
      window.dispatchEvent(new Event("mclips:logo"));
      return true;
    }
    if (id === "redes") {
      const usuario = ig.trim().replace(/^@/, "").toLowerCase();
      if (!usuario) return true; // opcional
      if (igGuardada === usuario) return true;
      if (!USUARIO_IG.test(usuario)) return fallo("El usuario de Instagram solo lleva letras, números, puntos y guiones bajos (hasta 30).");
      const r = await llamar("/api/cuentas", { metodo: "POST", cuerpo: { red: "instagram", usuario } });
      if (r.error) return fallo(r.error.mensaje);
      setIgGuardada(usuario);
      return true;
    }
    return true;
  }
  function fallo(m: string) { setError(m); return false; }

  async function siguiente() {
    if (paso === -1) { Sfx.advance(); setPaso(haySesion ? PASOS.findIndex((p) => p.id === "nombre") : 0); return; }
    if (!id || CON_BOTON_PROPIO.includes(id) || ocupado) return;
    setOcupado(true);
    const bien = await guardarPaso();
    setOcupado(false);
    if (bien) avanzar();
  }

  // Teclado: Enter para seguir (no dentro de un texto largo) y 1-N para elegir color.
  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      const en = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "Enter" && en !== "TEXTAREA" && en !== "BUTTON" && (paso === -1 || (id && !CON_BOTON_PROPIO.includes(id)))) {
        e.preventDefault(); void siguiente();
      }
      if (id === "color" && en !== "INPUT" && /^[1-9]$/.test(e.key)) {
        const c = COLORES[Number(e.key) - 1];
        if (c) { Sfx.click(); setColor(c.v); }
      }
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  // Barra: un segmento por bloque, lleno según los pasos hechos de ese bloque.
  const segmentos = BLOQUES.map((_, i) => {
    const del = PASOS.map((p, j) => ({ ...p, j })).filter((p) => p.b === i);
    const hechos = del.filter((p) => p.j < paso).length;
    return Math.round((hechos / del.length) * 100);
  });
  const colorFinal = color === "otro" ? colorOtro : color;

  function pregunta() {
    switch (id) {
      case "cuenta":
        return recuperar ? (
          <>
            <h2 className="cm-q__title" tabIndex={-1} ref={titulo}>Recupera tu acceso</h2>
            <FormRecuperar alVolver={() => setRecuperar(false)} alRecuperar={(c) => { setRecuperar(false); setClave(c); avanzar(); }} />
          </>
        ) : (
          <>
            <h2 className="cm-q__title" tabIndex={-1} ref={titulo}>Crea tu cuenta</h2>
            <p className="cm-q__help">Email y contraseña. Se guarda solo en este equipo.</p>
            <FormCuenta
              alOlvidar={() => setRecuperar(true)}
              alEntrar={(creada, c) => {
                setHaySesion(true);
                void cargarDatos();
                if (creada && c) { setClave(c); avanzar(); }
                else { Sfx.advance(); irA("nombre"); } // cuenta que ya existía: sin clave nueva
              }}
            />
          </>
        );
      case "clave":
        if (!clave) return <p className="cm-q__help">Tu clave ya está guardada.</p>;
        return (
          <>
            <h2 className="cm-q__title" tabIndex={-1} ref={titulo}>Guarda tu clave de recuperación</h2>
            <p className="cm-q__help">Solo se enseña una vez. Sin ella no podrás entrar si olvidas la contraseña.</p>
            <ClaveRecuperacion clave={clave} />
            <label className="mt-4 flex items-center gap-2">
              <input type="checkbox" checked={guardada} onChange={(e) => setGuardada(e.target.checked)} />
              <span>La he guardado en un sitio seguro</span>
            </label>
            <button type="button" className="cm-btn cm-btn--block mt-4" disabled={!guardada} onClick={() => { setClave(null); avanzar(); }}>Siguiente</button>
          </>
        );
      case "nombre":
        return (
          <>
            <h2 className="cm-q__title" tabIndex={-1} ref={titulo}>¿Cómo se llama tu marca?</h2>
            <p className="cm-q__help">Sale en la cabecera y en la bienvenida.</p>
            <input className="cm-input mt-3" value={nombre} maxLength={80} placeholder="SALVAJE" onChange={(e) => setNombre(e.target.value)} autoFocus />
          </>
        );
      case "color":
        return (
          <>
            <h2 className="cm-q__title" tabIndex={-1} ref={titulo}>¿Cuál es el color de tu marca?</h2>
            <p className="cm-q__help">Se usa en los títulos y recuadros de tus clips.</p>
            <div className="cm-opts" role="radiogroup" aria-label="Color de la marca">
              {COLORES.map((c, i) => (
                <button key={c.v} type="button" role="radio" aria-checked={color === c.v} className={`cm-opt${color === c.v ? " is-picked" : ""}`} onClick={() => { Sfx.click(); setColor(c.v); }}>
                  <span className="cm-opt__k">{i + 1}</span>
                  <span className="cm-swatch" style={{ background: c.v === "otro" ? colorOtro : c.v }} aria-hidden="true" />
                  {c.t}
                </button>
              ))}
            </div>
            {color === "otro" && (
              <label className="mt-3 flex items-center gap-3">
                <input type="color" className="!h-11 !w-16 !p-1" value={colorOtro} onChange={(e) => setColorOtro(e.target.value.toUpperCase())} />
                <span>{colorOtro}</span>
              </label>
            )}
          </>
        );
      case "cliente":
        return (
          <>
            <h2 className="cm-q__title" tabIndex={-1} ref={titulo}>¿A quién le hablas?</h2>
            <p className="cm-q__help">Tu cliente ideal en una o dos frases. Claude lo usa para elegir los mejores tramos.</p>
            <textarea className="cm-input mt-3" rows={4} value={cliente} placeholder="Ej.: emprendedores latinos en USA que quieren vender con contenido" onChange={(e) => setCliente(e.target.value)} />
          </>
        );
      case "logo":
        return (
          <>
            <h2 className="cm-q__title" tabIndex={-1} ref={titulo}>Sube tu logo</h2>
            <p className="cm-q__help">PNG, JPEG o WebP de hasta 2 MB. Si no lo tienes a mano, sigue: se pone luego en Mi marca.</p>
            <input className="mt-3" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setLogo(e.target.files?.[0] ?? null)} />
            {logoSubido && !logo && <p className="cm-q__help mt-2">✓ Ya tienes un logo subido.</p>}
          </>
        );
      case "conexiones":
        return (
          <>
            <span ref={titulo} tabIndex={-1} />
            <PasoConexiones alTerminar={avanzar} />
          </>
        );
      case "redes":
        return (
          <>
            <h2 className="cm-q__title" tabIndex={-1} ref={titulo}>¿Cuál es tu cuenta de Instagram?</h2>
            <p className="cm-q__help">Para medir y publicar tus clips. Puedes dejarlo vacío y añadirla luego en Cuentas.</p>
            {igGuardada ? (
              <p className="cm-q__help mt-3">✓ Ya conectada: <b>@{igGuardada}</b></p>
            ) : (
              <input className="cm-input mt-3" value={ig} placeholder="@tucuenta" autoCapitalize="none" spellCheck={false} onChange={(e) => setIg(e.target.value)} />
            )}
          </>
        );
      case "ubicacion":
        return (
          <>
            <span ref={titulo} tabIndex={-1} />
            <PasoUbicacion alTerminar={avanzar} />
          </>
        );
      default:
        return null;
    }
  }

  return (
    <div className="cmb">
      <div className="cm-pop__card" key={paso < 0 ? "portada" : paso >= PASOS.length ? "fin" : "quiz"}>
        {paso === -1 && (
          <div>
            <div className="cm-logo">
              <img src="/salvaje-logo.png" alt="SALVAJE" />
            </div>
            <span className="cm-eyebrow">SALVAJE · Content</span>
            <h1 className="cm-pop__title" tabIndex={-1} ref={titulo}>Bienvenido a tu fábrica de clips</h1>
            <p className="cm-pop__sub">Deja todo listo en 3 minutos y saca tus primeros clips.</p>
            <ul className="cm-bullets">
              <li><span>🎨</span>Tu marca: nombre, color, a quién le hablas y logo</li>
              <li><span>🔌</span>Tus conexiones: Claude, Codex, Zernio y tus claves</li>
              <li><span>📱</span>Tu Instagram y dónde publicas</li>
            </ul>
            <button type="button" className="cm-btn cm-btn--block" onClick={() => void siguiente()}>Empezar</button>
            <p className="cm-hint" style={{ marginTop: 14 }}>o pulsa Enter ↵</p>
          </div>
        )}

        {id && (
          <div className="cm-quiz">
            <div className="cm-quiz__top">
              <div className="cm-quiz__segs" aria-hidden="true">{segmentos.map((w, i) => <div key={i} className="cm-seg"><i style={{ width: `${w}%` }} /></div>)}</div>
              <button type="button" className="cm-icon-btn" onClick={() => setMudo(Sfx.alternar())} aria-label={mudo ? "Activar sonido" : "Silenciar"}>{mudo ? <VolumeX size={19} /> : <Volume2 size={19} />}</button>
            </div>
            <div className="cm-q" key={`${id}${recuperar ? "-r" : ""}`}>
              <div className="cm-q__meta"><span className="cm-q__blk">Bloque {PASOS[paso].b + 1} · <b>{BLOQUES[PASOS[paso].b]}</b></span><span className="cm-q__count">{paso + 1} / {PASOS.length}</span></div>
              {pregunta()}
              <p className="cm-err" role="alert">{error}</p>
            </div>
            {!CON_BOTON_PROPIO.includes(id) && (
              <>
                <div className="cm-quiz__nav">
                  <button type="button" className="cm-back" onClick={atras}><ArrowLeft size={16} /> Atrás</button>
                  <button type="button" className="cm-btn" disabled={ocupado} onClick={() => void siguiente()}>{ocupado ? "Guardando…" : "Siguiente"}</button>
                </div>
                <p className="cm-hint">{id === "color" ? `Pulsa 1-${COLORES.length} para elegir · Enter para seguir` : id === "cliente" ? "Pulsa Siguiente para seguir" : "Enter ↵ para seguir"}</p>
              </>
            )}
          </div>
        )}

        {paso === PASOS.length && (
          <div className="cm-result">
            <div className="cm-result__ok" aria-hidden="true">✓</div>
            <h1 className="cm-pop__title" tabIndex={-1} ref={titulo}>¡Todo listo!</h1>
            <div className="cm-sum">
              <div><span>Marca</span><b>{nombre.trim() || "—"}</b></div>
              <div><span>Color</span><b style={{ color: colorFinal }}>● {COLORES.find((c) => c.v === color)?.t ?? colorFinal}</b></div>
              <div><span>Logo</span><b>{logoSubido ? "Subido ✓" : "Pendiente"}</b></div>
              <div><span>Instagram</span><b>{igGuardada ? `@${igGuardada}` : "Pendiente"}</b></div>
            </div>
            <button type="button" className="cm-btn cm-btn--block" onClick={() => { Sfx.advance(); window.location.assign("/"); }}>Empezar a crear clips</button>
          </div>
        )}
      </div>
    </div>
  );
}
