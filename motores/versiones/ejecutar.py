"""Motor versiones: 5 variantes de un clip vertical, cada una con una huella dHash distinta.

    python3 motores/versiones/ejecutar.py --entrada <carpeta>/entrada.json

entradas.video (clip vertical) y, opcional, entradas.titulo (PNG con transparencia con el título ya
dibujado; ffmpeg de este equipo no tiene drawtext). Si en vez del PNG llega opciones.titulo_texto, el PNG lo
dibuja HyperFrames (comun/titulo.py, decisión P3); si llegan los dos, manda el PNG.
-> salida/version_1.mp4 … version_5.mp4 y datos.versiones[{numero, formato, archivo, huella_dhash, cambios}].

Las 5 versiones son la base y los cuatro formatos de título (FR-022, tabla version.formato):
  1 base               vídeo completo, sin título
  2 vertical_completo  vídeo completo con el título arriba (zona segura del 14 %) todo el rato
  3 franjas_titulo     vídeo entero encogido al centro sobre negro (franjas); título en la franja de arriba
  4 titulo_subrayado   vídeo completo con el título arriba todo el rato y una raya debajo
  5 titulo_desaparece  vídeo completo con el título arriba solo hasta el segundo 3
Además cada versión cambia encuadre (escala y posición), ritmo (velocidad), final (segundos recortados)
y audio, para que las huellas dHash queden a más de 8 entre sí. Quita los metadatos (-map_metadata -1).
NUNCA recorta ni voltea el cuadro (R3-11): el reel ya lleva los subtítulos y el cierre incrustados, y un zoom o
un espejo los cortaba o los dejaba al revés. Solo encoge (escala <= 1) sobre el propio vídeo difuminado.

V2-FR-061 (método de MaesTrials): cada versión cambia también el gancho y el orden de la información.
  - Gancho: el texto de arriba. Llega en opciones.ganchos (5 textos distintos) o sale de opciones.titulo_texto con
    5 plantillas (ganchos_de_titulo). Cada uno lo dibuja HyperFrames (comun/titulo.py). En la versión «base» el gancho
    se ve solo los 3 primeros segundos, como en MaesTrials. Si solo llega el PNG (entradas.titulo), no hay gancho
    distinto: el PNG va en todas, como antes.
  - Orden: el clip se parte en tramos (opciones.tramos = [[inicio, fin], …] seguidos desde 0, de 3 a 8; o 3 iguales)
    y cada versión los monta en otro orden (ordenes_de_tramos). La duración no cambia.
  datos.versiones[].gancho (o null), datos.versiones[].cambios.orden_tramos y datos.tramos.
"""
from __future__ import annotations

import itertools
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from comun import huella, motor, titulo as dibujo_titulo  # noqa: E402

# escala del cuadro entero (<= 1) y dónde va (arriba, centro, abajo), color, velocidad, segundos recortados al final,
# filtro de audio. Medido con el reel real de R3-11: las 10 parejas quedan entre 18 y 24,5 de distancia (umbral 8).
RECETAS = [
    {"escala": 1.00, "posicion": "centro", "color": "", "velocidad": 1.00, "recorte_final_s": 0.0, "audio": "volume=1.0,highpass=f=80"},
    {"escala": 0.90, "posicion": "arriba", "color": "", "velocidad": 1.04, "recorte_final_s": 0.4, "audio": "volume=1.1,equalizer=f=3000:t=q:w=1:g=3"},
    {"escala": 0.76, "posicion": "centro", "color": "", "velocidad": 1.08, "recorte_final_s": 0.8, "audio": "volume=0.9,equalizer=f=200:t=q:w=1:g=-3"},
    {"escala": 0.84, "posicion": "arriba", "color": "", "velocidad": 0.96, "recorte_final_s": 1.2, "audio": "volume=1.2,lowpass=f=12000"},
    {"escala": 0.88, "posicion": "abajo", "color": "eq=saturation=1.25:contrast=1.06", "velocidad": 1.12, "recorte_final_s": 1.6, "audio": "volume=1.05,highpass=f=120,lowpass=f=10000"},
]


def _medida_vista(pista: dict) -> tuple[int, int]:
    ancho, alto = int(pista["width"]), int(pista["height"])
    giro = next((d["rotation"] for d in pista.get("side_data_list", []) if "rotation" in d), 0)
    return (alto, ancho) if abs(int(giro)) % 180 == 90 else (ancho, alto)


def tamano(video: Path) -> tuple[int, int]:
    """Ancho y alto tal como se ve: con un giro de 90° en los metadatos (móviles) ffmpeg ya entrega la imagen girada."""
    proc = motor.correr(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                         "stream=width,height:stream_side_data=rotation", "-of", "json", str(video)],
                        "video_ilegible", "No se pudo leer el vídeo.", text=True)
    return _medida_vista(json.loads(proc.stdout)["streams"][0])


def sondear(video: Path) -> tuple[float, int, int, bool]:
    """(duración, ancho, alto, tiene audio) con UNA llamada a ffprobe. Da lo mismo que motor.duracion_imagen_s, tamano
    y tiene_audio por separado: duración de la imagen con el mismo criterio (motor.duracion_de_la_imagen: la de la
    primera pista de vídeo, sin pasar de la del archivo), medida (con giro) de esa pista y si hay alguna pista de audio.
    Con audio más largo que la imagen, la duración del formato contaría segundos sin fotogramas y la huella de la
    versión no se podría calcular (H14). Sin pista de vídeo (solo sonido): `sin_imagen`, como los demás motores."""
    ilegible = "No se pudo leer el vídeo. Prueba con otro archivo o expórtalo de nuevo."
    proc = motor.correr(["ffprobe", "-v", "error", "-show_entries",
                         "format=duration:stream=codec_type,width,height,duration:stream_side_data=rotation", "-of", "json",
                         str(video)], "video_ilegible", ilegible, text=True)
    try:
        info = json.loads(proc.stdout)
        pistas = info.get("streams", [])
    except (ValueError, AttributeError) as e:
        raise motor.ErrorMotor("video_ilegible", ilegible, f"ffprobe no devolvió JSON: {e!r}; {proc.stdout.strip()[-500:]}")
    imagen = next((p for p in pistas if p.get("codec_type") == "video"), None)
    if imagen is None:
        if not info.get("format"):
            raise motor.ErrorMotor("video_ilegible", ilegible, f"ffprobe no devolvió formato: {proc.stdout.strip()[-500:]}")
        raise motor.error_sin_imagen()
    duracion = motor.duracion_de_la_imagen(motor.numero_o_nada(info.get("format", {}).get("duration")),
                                           motor.numero_o_nada(imagen.get("duration")))
    try:
        ancho, alto = _medida_vista(imagen)
    except (ValueError, KeyError, TypeError) as e:
        raise motor.ErrorMotor("video_ilegible", ilegible, f"ffprobe no devolvió la medida: {e!r}; {proc.stdout.strip()[-500:]}")
    if duracion is None:
        raise motor.ErrorMotor("video_ilegible", ilegible, f"ffprobe no devolvió duración: {proc.stdout.strip()[-500:]}")
    return duracion, ancho, alto, any(p.get("codec_type") == "audio" for p in pistas)


# Si una versión sale con la huella a 8 o menos de otra ya hecha, se rehace con estos cambios encima de su receta
# (se encoge un poco más y cambia de sitio; sin recortar ni voltear).
RESERVAS = [
    {"escala_extra": -0.06, "posicion": "abajo"},
    {"escala_extra": -0.12, "posicion": "arriba", "color": "eq=saturation=1.3:contrast=1.08"},
]


def aplicar_reserva(receta: dict, extra: dict) -> dict:
    r = dict(receta, **extra)
    if "escala_extra" in r:
        r["escala"] = round(r["escala"] + r.pop("escala_extra"), 3)
    return r


def elegir_receta(receta: dict, previas: list[list[str]], crear) -> tuple[dict, list[str], int]:
    """Crea la versión con su receta y, si se parece a una previa, con las reservas. Devuelve (receta, huella, intentos)."""
    intentos = 0
    for extra in [{}] + RESERVAS:
        r = aplicar_reserva(receta, extra)
        h = crear(r)
        intentos += 1
        if not any(huella.mismo_video(h, otra) for otra in previas):
            return r, h, intentos
    return r, h, intentos


FORMATOS = ["base", "vertical_completo", "franjas_titulo", "titulo_subrayado", "titulo_desaparece"]
SEGUNDOS_TITULO = 3.0
ZONA_SEGURA_ARRIBA = 0.14   # las guías de reels piden dejar libre el 14 % de arriba
ZONA_SEGURA_LADO = 0.06
ANCHO_MAX_TITULO = 0.80
BANDA = 0.76                # alto del vídeo encogido en «franjas_titulo» (sin recortar: el cuadro entero)


def _par(n: float) -> int:
    return max(2, int(n) // 2 * 2)


def filtro(formato: str, r: dict, ancho: int, alto: int, titulo: tuple[int, int] | None) -> str:
    """filter_complex de una versión: [0:v] el clip, [1:v] el título (si hay). Sale [v]."""
    ritmo = f"setsar=1,setpts=PTS/{r['velocidad']}" + (f",{r['color']}" if r.get("color") else "")
    if formato == "franjas_titulo":
        # FR-022: franjas negras. El cuadro entero encogido al centro (antes se recortaba a una banda).
        banda = _par(alto * BANDA)
        base = (f"[0:v]scale=-2:{banda}:flags=lanczos,pad={ancho}:{alto}:(ow-iw)/2:(oh-ih)/2:black,{ritmo}[b]")
    elif r["escala"] >= 1.0:
        base = f"[0:v]scale={ancho}:{alto}:flags=lanczos,{ritmo}[b]"
    else:
        w, h = _par(ancho * r["escala"]), _par(alto * r["escala"])
        y = {"arriba": int(alto * 0.015), "abajo": alto - h - int(alto * 0.02)}.get(r.get("posicion"), (alto - h) // 2)
        base = (f"[0:v]split[vf][vp];[vf]scale={ancho}:{alto},boxblur=40:4,eq=brightness=-0.15[vb];"
                f"[vp]scale={w}:{h}:flags=lanczos[vc];[vb][vc]overlay={(ancho - w) // 2}:{y},{ritmo}[b]")
    if formato == "base" or titulo is None:
        return base.replace("[b]", "[v]")
    tw, th = titulo
    escala = f"[1:v]scale={tw}:{th}[t]"
    if formato == "franjas_titulo":
        franja = (alto - _par(alto * BANDA)) // 2
        x, y = (ancho - tw) // 2, max(0, (franja - th) // 2)
        return f"{base};{escala};[b][t]overlay={x}:{y},format=yuv420p[v]"
    x, y = int(ancho * ZONA_SEGURA_LADO), int(alto * ZONA_SEGURA_ARRIBA)
    if formato == "titulo_subrayado":
        raya = max(4, alto // 240)
        return (f"{base};{escala};[b][t]overlay={x}:{y},"
                f"drawbox=x={x}:y={y + th + raya}:w={tw}:h={raya}:color=white:t=fill,format=yuv420p[v]")
    hasta = SEGUNDOS_TITULO
    if formato == "vertical_completo":
        return f"{base};{escala};[b][t]overlay={x}:{y},format=yuv420p[v]"
    # titulo_desaparece: igual de arriba pero se funde y se va a los 3 s
    return (f"{base};[1:v]scale={tw}:{th},format=rgba,loop=-1:1,fps=30,"
            f"fade=t=out:st={hasta - 0.4}:d=0.4:alpha=1[t];[b][t]overlay={x}:{y}:shortest=1:"
            f"enable='lte(t,{hasta})',format=yuv420p[v]")


TRAMOS_POR_DEFECTO = 3
TRAMOS_MAXIMOS = 8
TRAMO_MINIMO_S = 0.5
PLANTILLAS_GANCHO = ["{t}", "Nadie te cuenta esto: {t}", "¿Lo sabías? {t}", "Mira hasta el final: {t}",
                     "Esto lo cambia todo: {t}"]


def ordenes_de_tramos(n: int) -> list[list[int]]:
    """5 órdenes distintos de n tramos (n >= 3): el primero es el original."""
    return [list(o) for o in itertools.islice(itertools.permutations(range(n)), len(FORMATOS))]


def ganchos_de_titulo(texto: str) -> list[str]:
    """5 ganchos distintos a partir del título, con las plantillas; si no caben, se acorta el título con «…»."""
    t = texto.strip()
    salida = []
    for plantilla in PLANTILLAS_GANCHO:
        hueco = dibujo_titulo.MAX_CARACTERES - len(plantilla.replace("{t}", ""))
        corto = t if len(t) <= hueco else t[:hueco - 1].rstrip() + "…"
        salida.append(plantilla.format(t=corto))
    return salida


def _tramos_invalidos(detalle: str) -> motor.ErrorMotor:
    return motor.ErrorMotor("tramos_invalidos", f"Los tramos tienen que ser de {TRAMOS_POR_DEFECTO} a {TRAMOS_MAXIMOS}, "
                            "seguidos desde el segundo 0 y dentro del clip ([[inicio, fin], …]).", detalle)


def tramos_del_clip(opciones: dict, duracion: float) -> list[list[float]]:
    """Los tramos de información del clip: los de opciones.tramos (comprobados) o 3 iguales."""
    dados = opciones.get("tramos")
    if dados is None:
        paso = duracion / TRAMOS_POR_DEFECTO
        cortes = [round(paso * i, 3) for i in range(TRAMOS_POR_DEFECTO)] + [round(duracion, 3)]
        return [[float(a), float(b)] for a, b in zip(cortes, cortes[1:])]
    if not isinstance(dados, list) or not TRAMOS_POR_DEFECTO <= len(dados) <= TRAMOS_MAXIMOS:
        raise _tramos_invalidos(f"tramos={dados!r}")
    tramos, anterior = [], 0.0
    for t in dados:
        if (not isinstance(t, list) or len(t) != 2 or not all(isinstance(x, (int, float)) for x in t)
                or abs(float(t[0]) - anterior) > 0.01 or float(t[1]) - float(t[0]) < TRAMO_MINIMO_S):
            raise _tramos_invalidos(f"tramo={t!r}")
        tramos.append([float(t[0]), float(t[1])])
        anterior = float(t[1])
    if anterior > duracion + 0.05:
        raise _tramos_invalidos(f"fin={anterior} duracion={duracion}")
    return tramos


def ganchos_de_opciones(opciones: dict) -> list[str] | None:
    """opciones.ganchos comprobados (5 textos distintos de 1 a 120 caracteres); None si no llegan."""
    dados = opciones.get("ganchos")
    if dados is None:
        return None
    if (not isinstance(dados, list) or len(dados) != len(FORMATOS) or not all(isinstance(g, str) for g in dados)
            or any(not g.strip() or len(g.strip()) > dibujo_titulo.MAX_CARACTERES for g in dados)
            or len({g.strip().lower() for g in dados}) != len(dados)):
        raise motor.ErrorMotor("ganchos_invalidos", f"Hacen falta {len(FORMATOS)} ganchos distintos, de 1 a "
                               f"{dibujo_titulo.MAX_CARACTERES} caracteres cada uno.", f"ganchos={dados!r}")
    return [g.strip() for g in dados]


def montaje(tramos: list[list[float]], orden: list[int], fin: float, con_audio: bool) -> str:
    """filter_complex que monta los tramos (recortados a `fin`) en ese orden: sale [src] y, con audio, [srca]."""
    partes, v, a = [], [], []
    for i in orden:
        inicio, final = tramos[i][0], min(tramos[i][1], fin)
        if final - inicio < 0.05:
            continue
        partes.append(f"[0:v]trim=start={inicio:.3f}:end={final:.3f},setpts=PTS-STARTPTS[s{i}]")
        v.append(f"[s{i}]")
        if con_audio:
            partes.append(f"[0:a]atrim=start={inicio:.3f}:end={final:.3f},asetpts=PTS-STARTPTS[a{i}]")
            a.append(f"[a{i}]")
    partes.append(f"{''.join(v)}concat=n={len(v)}:v=1:a=0[src]")
    if con_audio:
        partes.append(f"{''.join(a)}concat=n={len(a)}:v=0:a=1[srca]")
    return ";".join(partes)


def medida_titulo(png: Path, ancho: int) -> tuple[int, int]:
    w, h = tamano(png)
    maximo = ancho * ANCHO_MAX_TITULO
    if w > maximo:
        w, h = maximo, h * maximo / w
    return _par(w), _par(h)


def trabajo(ctx: motor.Contexto) -> None:
    video = ctx.ruta_entrada("video")
    titulo_png = ctx.ruta_entrada("titulo") if "titulo" in ctx.entrada.get("entradas", {}) else None
    motor.exigir_programa("ffmpeg")
    texto_titulo = str(ctx.opciones.get("titulo_texto") or "").strip()
    ganchos = ganchos_de_opciones(ctx.opciones)
    duracion, ancho, alto, con_audio = sondear(video)
    minimo = max(huella.SEGUNDOS) + 1 + max(r["recorte_final_s"] for r in RECETAS)
    if duracion < minimo:
        raise motor.ErrorMotor("video_corto", f"El clip dura {duracion:.1f} s y hacen falta al menos {minimo:.0f} s para crear 5 versiones.",
                               f"duracion_s={duracion}")
    tramos = tramos_del_clip(ctx.opciones, duracion)
    ordenes = ordenes_de_tramos(len(tramos))
    if abs(ancho / alto - 9 / 16) > 0.02:  # H32: se avisa, no se rechaza (el flujo normal es 1080x1920)
        ctx.aviso(f"El clip no es vertical 9:16 ({ancho}x{alto}): las versiones salen con esa misma forma.")
    ancho, alto = ancho - ancho % 2, alto - alto % 2
    if ganchos is None and titulo_png is None and texto_titulo:
        ganchos = ganchos_de_titulo(texto_titulo)
    pngs: list[Path | None] = [titulo_png] * len(FORMATOS)
    if ganchos:
        # V2-FR-061 y P3: un gancho por versión, cada uno dibujado por HyperFrames
        ctx.progreso(0.02, "dibujando los ganchos")
        inicio_t = time.monotonic()
        pngs = [dibujo_titulo.dibujar(g, int(ancho * ANCHO_MAX_TITULO), ctx.salida / "titulo" / f"gancho_{n}",
                                      ctx.salida / "titulo" / f"gancho_{n}.png") for n, g in enumerate(ganchos, start=1)]
        ctx.medir("titulo", inicio_t)
    if pngs[0] is None:
        ctx.aviso("No llegó el título dibujado (entradas.titulo): las versiones con título salen sin él.")
    total = time.monotonic()
    versiones = []
    for n, (formato, receta, orden, png) in enumerate(zip(FORMATOS, RECETAS, ordenes, pngs), start=1):
        inicio = time.monotonic()
        ctx.progreso(0.05 + 0.9 * (n - 1) / len(RECETAS), f"versión {n} de {len(RECETAS)}")
        destino = ctx.salida / f"version_{n}.mp4"
        # la base lleva su gancho solo los 3 primeros segundos (MaesTrials); sin gancho, sin título como siempre
        forma = "titulo_desaparece" if formato == "base" and ganchos else formato
        usa_titulo = png is not None and forma != "base"
        titulo = medida_titulo(png, ancho) if usa_titulo else None

        def crear(r: dict) -> list[str]:
            fin = duracion - r["recorte_final_s"]
            # «-t» va ANTES de «-i»: limita lo que se lee del original. Después de «-i» se mediría ya con la velocidad
            # aplicada y, con velocidad mayor que 1, no recortaría nada.
            args = ["ffmpeg", "-v", "error", "-y", "-t", f"{fin:.3f}", "-i", str(video)]
            if usa_titulo:
                args += ["-i", str(png)]
            # los tramos se montan en el orden de esta versión ([src], [srca]) y encima va su receta, como antes
            grafo = montaje(tramos, orden, fin, con_audio) + ";" + filtro(forma, r, ancho, alto, titulo).replace("[0:v]", "[src]")
            if con_audio:
                grafo += f";[srca]{r['audio']},atempo={r['velocidad']}[a]"
            args += ["-filter_complex", grafo, "-map", "[v]"]
            if con_audio:
                args += ["-map", "[a]", "-c:a", "aac"]
            args += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
                     "-map_metadata", "-1", "-movflags", "+faststart", str(destino)]
            motor.correr(args, "version_fallida", f"No se pudo crear la versión {n} ({formato}).")
            return huella.huella_video(destino)

        r, h, intentos = elegir_receta(receta, [v["huella_dhash"] for v in versiones], crear)
        ctx.medir(f"version_{n}", inicio)
        ctx.anadir_archivo(destino, "video")
        versiones.append({"numero": n, "formato": formato, "archivo": ctx.archivos[-1]["ruta"], "huella_dhash": h,
                          "intentos": intentos, "gancho": ganchos[n - 1] if ganchos else None,
                          "cambios": {"encuadre": [r["escala"], r.get("posicion", "centro")], "velocidad": r["velocidad"],
                                      "recorte_final_s": r["recorte_final_s"], "audio": r["audio"],
                                      "color": r.get("color", ""), "orden_tramos": orden}})
    ctx.medir("total", total)
    for i, a in enumerate(versiones):
        for b in versiones[i + 1:]:
            if huella.mismo_video(a["huella_dhash"], b["huella_dhash"]):
                ctx.aviso(f"Las versiones {a['numero']} y {b['numero']} se parecen demasiado (huella a "
                          f"{huella.distancia(a['huella_dhash'], b['huella_dhash']):.1f} de 8 o menos).")
    ctx.datos.update({"duracion_s": duracion, "tramos": tramos, "versiones": versiones})


if __name__ == "__main__":
    sys.exit(motor.ejecutar("versiones", trabajo))
