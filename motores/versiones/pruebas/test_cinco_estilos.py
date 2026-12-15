"""Historia 6 / V2-SC-005 en simulación: el mismo bruto sale en 5 estilos × 5 versiones.

Simulación: el clip editado de cada estilo lo hace aquí ffmpeg (5 aspectos distintos del mismo bruto) en vez de reelkit,
y HyperFrames es el programa falso de test_titulo.py. Lo que se prueba es lo de este motor: de cada estilo salen 5
versiones con huella, gancho y orden de tramos distintos; 25 vídeos en total.
"""
from __future__ import annotations

import itertools
import subprocess
import sys
from pathlib import Path

import pytest

from comun import huella
from conftest import ejecutar_motor, hace_falta

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_titulo import FALSO  # noqa: E402

# Lo que cambia cada «estilo» simulado sobre el mismo bruto (color, contraste, viñeta, nitidez…).
ESTILOS = {
    "viral": "eq=saturation=1.6:contrast=1.15",
    "motion": "hue=h=90,eq=brightness=0.04",
    "talking_head": "eq=saturation=0.6,vignette",
    "clientes_hugo": "colorchannelmixer=rr=0.9:gg=1.1:bb=0.8,unsharp",
    "minimal": "format=gray,format=yuv420p",
}


@pytest.fixture(scope="module")
def bruto(tmp_path_factory):
    hace_falta("ffmpeg", "ffprobe")
    ruta = tmp_path_factory.mktemp("bruto") / "bruto.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "mandelbrot=size=540x960:rate=30",
                    "-f", "lavfi", "-i", "sine=frequency=330:duration=14", "-t", "14", "-c:v", "libx264",
                    "-pix_fmt", "yuv420p", "-c:a", "aac", str(ruta)], check=True)
    return ruta


def test_el_mismo_bruto_en_5_estilos_por_5_versiones(bruto, crear_trabajo, tmp_path, tmp_path_factory):
    falso = tmp_path / "hf_falso.py"
    falso.write_text(FALSO.format(python=sys.executable), encoding="utf-8")
    falso.chmod(0o755)
    salidas = []
    for nombre, look in ESTILOS.items():
        editado = tmp_path_factory.mktemp(nombre) / "clip.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(bruto), "-vf", look, "-c:v", "libx264", "-pix_fmt", "yuv420p",
                        "-c:a", "copy", str(editado)], check=True)
        entrada = crear_trabajo("versiones", {"video": editado}, {"titulo_texto": f"Así edita el estilo {nombre}"})
        proc, res = ejecutar_motor("versiones", entrada, {"MCLIPS_HYPERFRAMES": str(falso)})
        assert proc.returncode == 0, (nombre, proc.stderr, res)
        vs = res["datos"]["versiones"]
        assert len(vs) == 5 and all((entrada.parent / v["archivo"]).is_file() for v in vs), nombre
        assert len({v["gancho"] for v in vs}) == 5, nombre
        assert len({tuple(v["cambios"]["orden_tramos"]) for v in vs}) == 5, nombre
        for a, b in itertools.combinations(vs, 2):
            assert not huella.mismo_video(a["huella_dhash"], b["huella_dhash"]), (nombre, a["numero"], b["numero"])
        salidas.append(vs)
        # la carpeta de trabajo de crear_trabajo se reutiliza: se aparta la salida de este estilo
        (entrada.parent / "salida").rename(tmp_path / f"salida_{nombre}")
    assert sum(len(vs) for vs in salidas) == 25
    assert len({v["gancho"] for vs in salidas for v in vs}) == 25
