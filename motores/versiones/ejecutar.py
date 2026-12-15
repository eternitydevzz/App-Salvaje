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
"""
from __future__ import annotations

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
    duracion, ancho, alto, con_audio = sondear(video)
    minimo = max(huella.SEGUNDOS) + 1 + max(r["recorte_final_s"] for r in RECETAS)
    if duracion < minimo:
        raise motor.ErrorMotor("video_corto", f"El clip dura {duracion:.1f} s y hacen falta al menos {minimo:.0f} s para crear 5 versiones.",
                               f"duracion_s={duracion}")
    if abs(ancho / alto - 9 / 16) > 0.02:  # H32: se avisa, no se rechaza (el flujo normal es 1080x1920)
        ctx.aviso(f"El clip no es vertical 9:16 ({ancho}x{alto}): las versiones salen con esa misma forma.")
    ancho, alto = ancho - ancho % 2, alto - alto % 2
    if titulo_png is None and texto_titulo:
        # P3: el PNG lo dibuja HyperFrames, una sola vez para las cuatro versiones con título
        ctx.progreso(0.02, "dibujando el título")
        inicio_t = time.monotonic()
        titulo_png = dibujo_titulo.dibujar(texto_titulo, int(ancho * ANCHO_MAX_TITULO), ctx.salida / "titulo",
                                           ctx.salida / "titulo" / "titulo.png")
        ctx.medir("titulo", inicio_t)
    titulo = medida_titulo(titulo_png, ancho) if titulo_png else None
    if titulo is None:
        ctx.aviso("No llegó el título dibujado (entradas.titulo): las versiones con título salen sin él.")
    total = time.monotonic()
    versiones = []
    for n, (formato, receta) in enumerate(zip(FORMATOS, RECETAS), start=1):
        inicio = time.monotonic()
        ctx.progreso(0.05 + 0.9 * (n - 1) / len(RECETAS), f"versión {n} de {len(RECETAS)}")
        destino = ctx.salida / f"version_{n}.mp4"

        def crear(r: dict) -> list[str]:
            fin = duracion - r["recorte_final_s"]
            # «-t» va ANTES de «-i»: limita lo que se lee del original. Después de «-i» se mediría ya con la velocidad
            # aplicada y, con velocidad mayor que 1, no recortaría nada.
            args = ["ffmpeg", "-v", "error", "-y", "-t", f"{fin:.3f}", "-i", str(video)]
            if titulo_png and formato != "base":
                args += ["-i", str(titulo_png)]
            args += ["-filter_complex", filtro(formato, r, ancho, alto, titulo), "-map", "[v]"]
            if con_audio:
                args += ["-map", "0:a:0", "-af", f"{r['audio']},atempo={r['velocidad']}", "-c:a", "aac"]
            args += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
                     "-map_metadata", "-1", "-movflags", "+faststart", str(destino)]
            motor.correr(args, "version_fallida", f"No se pudo crear la versión {n} ({formato}).")
            return huella.huella_video(destino)

        r, h, intentos = elegir_receta(receta, [v["huella_dhash"] for v in versiones], crear)
        ctx.medir(f"version_{n}", inicio)
        ctx.anadir_archivo(destino, "video")
        versiones.append({"numero": n, "formato": formato, "archivo": ctx.archivos[-1]["ruta"], "huella_dhash": h,
                          "intentos": intentos,
                          "cambios": {"encuadre": [r["escala"], r.get("posicion", "centro")], "velocidad": r["velocidad"],
                                      "recorte_final_s": r["recorte_final_s"], "audio": r["audio"],
                                      "color": r.get("color", "")}})
    ctx.medir("total", total)
    for i, a in enumerate(versiones):
        for b in versiones[i + 1:]:
            if huella.mismo_video(a["huella_dhash"], b["huella_dhash"]):
                ctx.aviso(f"Las versiones {a['numero']} y {b['numero']} se parecen demasiado (huella a "
                          f"{huella.distancia(a['huella_dhash'], b['huella_dhash']):.1f} de 8 o menos).")
    ctx.datos.update({"duracion_s": duracion, "versiones": versiones})


if __name__ == "__main__":
    sys.exit(motor.ejecutar("versiones", trabajo))
