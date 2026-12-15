"""Motor reelkit: casos límite (vídeos sintéticos cortos y un kit falso que no renderiza con HyperFrames)."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

from conftest import ejecutar_motor, hace_falta
from test_reelkit import KIT_FALSO

# La voz (el audio) sigue hasta el segundo 12, pero la imagen acaba en el 7.
DETECTAR_MAS_ALLA = r'''
def detect_speech(src, noise=-35, min_sil=0.2, pad=0.06):
    return [[0.0, 4.0], [5.0, 12.0]]
'''


def kit_con(tmp_path: Path, detectar: str) -> Path:
    carpeta = tmp_path / "kit"
    carpeta.mkdir()
    (carpeta / "reelkit.py").write_text(detectar + "\nif __name__ == '__main__':\n" +
                                        "\n".join("    " + l for l in KIT_FALSO.strip().splitlines()) + "\n",
                                        encoding="utf-8")
    return carpeta


def duraciones(ruta: Path) -> dict[str, float]:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,duration", "-of", "json",
                          str(ruta)], capture_output=True, text=True, check=True).stdout
    return {p["codec_type"]: float(p["duration"]) for p in json.loads(out)["streams"]}


def test_la_voz_que_sigue_tras_la_imagen_no_deja_el_reel_sin_imagen(crear_trabajo, tmp_path):
    """Con audio más largo que la imagen, el reel tenía 6,5 s de imagen y 12 s de voz (el resto, sin fotogramas).
    Los tramos de voz se cortan donde acaba la imagen, y se avisa."""
    hace_falta("ffmpeg", "ffprobe")
    video = tmp_path / "imagen_corta.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=180x320:rate=30:duration=7",
                    "-f", "lavfi", "-i", "sine=frequency=440:duration=13", "-c:v", "libx264", "-preset", "ultrafast",
                    "-pix_fmt", "yuv420p", "-c:a", "aac", str(video)], check=True)
    spec = tmp_path / "spec.json"
    spec.write_text(json.dumps({"scenes": [], "footage": "assets/talk_tight.mp4"}), encoding="utf-8")
    tr = tmp_path / "transcripcion.json"
    tr.write_text(json.dumps({"palabras": [{"texto": "Hola.", "inicio": 0.1, "fin": 0.5}]}), encoding="utf-8")
    entrada = crear_trabajo("reelkit", {"video": video, "transcripcion": tr, "spec": spec})
    proc, res = ejecutar_motor("reelkit", entrada, {"MCLIPS_REELKIT": str(kit_con(tmp_path, DETECTAR_MAS_ALLA))})
    assert res["estado"] == "ok", res["error"]
    segmentos = json.loads((entrada.parent / "salida" / "proyecto" / "segments.json").read_text())["segments"]
    assert segmentos[-1][1] <= 7.05, segmentos
    d = duraciones(entrada.parent / "salida" / "reel.mp4")
    assert abs(d["video"] - d["audio"]) < 0.3, d
    assert any("imagen" in a for a in res["avisos"]), res["avisos"]


def test_unas_centesimas_de_audio_de_mas_no_avisan(crear_trabajo, tmp_path):
    """Lo normal es que el audio acabe unas centésimas después de la imagen: se recorta sin aviso."""
    hace_falta("ffmpeg", "ffprobe")
    video = tmp_path / "normal.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=180x320:rate=30:duration=10",
                    "-f", "lavfi", "-i", "sine=frequency=440:duration=10.1", "-c:v", "libx264", "-preset", "ultrafast",
                    "-pix_fmt", "yuv420p", "-c:a", "aac", str(video)], check=True)
    spec = tmp_path / "spec.json"
    spec.write_text(json.dumps({"scenes": [], "footage": "assets/talk_tight.mp4"}), encoding="utf-8")
    tr = tmp_path / "transcripcion.json"
    tr.write_text(json.dumps({"palabras": [{"texto": "Hola.", "inicio": 0.1, "fin": 0.5}]}), encoding="utf-8")
    detectar = "def detect_speech(src, noise=-35, min_sil=0.2, pad=0.06):\n    return [[0.0, 4.0], [5.0, 10.1]]\n"
    entrada = crear_trabajo("reelkit", {"video": video, "transcripcion": tr, "spec": spec})
    proc, res = ejecutar_motor("reelkit", entrada, {"MCLIPS_REELKIT": str(kit_con(tmp_path, detectar))})
    assert res["estado"] == "ok", res["error"]
    assert not any("imagen" in a for a in res["avisos"]), res["avisos"]
