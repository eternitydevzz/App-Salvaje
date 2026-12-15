"""Motor recortar con opciones.tramo (F10, ampliar un clip ±10 s): corta EXACTAMENTE ese tramo del bruto."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path

import jsonschema
import pytest

from conftest import ejecutar_motor, esquema, hace_falta

SIN_CARA = {"MCLIPS_YUNET_MODELO": "/no-existe.onnx"}
BRUTO_S = 40


def palabras_de(segundos: float) -> list[dict]:
    palabras, t, n = [], 0.0, 0
    while t < segundos - 4:
        for i in range(6):
            palabras.append({"texto": f"palabra{n}" + ("." if i == 5 else ""), "inicio": round(t, 3),
                             "fin": round(t + 0.4, 3)})
            t += 0.5
            n += 1
        t += 0.6
    return palabras


@pytest.fixture(scope="module")
def bruto(tmp_path_factory) -> Path:
    hace_falta("ffmpeg", "ffprobe")
    ruta = tmp_path_factory.mktemp("bruto") / "bruto.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"testsrc=size=320x180:rate=15:duration={BRUTO_S}",
                    "-f", "lavfi", "-i", f"sine=frequency=440:duration={BRUTO_S}", "-c:v", "libx264", "-preset",
                    "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", str(ruta)], check=True)
    return ruta


@pytest.fixture()
def lanzar(crear_trabajo, bruto, tmp_path):
    def _lanzar(opciones: dict, palabras: list[dict] | None = None):
        tr = tmp_path / "transcripcion.json"
        tr.write_text(json.dumps({"palabras": palabras_de(BRUTO_S) if palabras is None else palabras}), encoding="utf-8")
        entrada = crear_trabajo("recortar", {"video": bruto, "transcripcion": tr}, opciones)
        proc, res = ejecutar_motor("recortar", entrada, SIN_CARA)
        return entrada.parent, proc, res
    return _lanzar


def sondear(ruta: Path) -> tuple[int, int, float]:
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=width,height:format=duration", "-of", "json", str(ruta)],
                         capture_output=True, text=True, check=True).stdout
    datos = json.loads(out)
    return datos["streams"][0]["width"], datos["streams"][0]["height"], float(datos["format"]["duration"])


def test_tramo_bueno_corta_exactamente_ese_tramo_en_vertical(lanzar):
    carpeta, proc, res = lanzar({"tramo": {"inicio": 7.5, "fin": 25.5}})
    assert proc.returncode == 0, proc.stderr
    jsonschema.validate(res, esquema("resultado.schema.json"))
    assert res["estado"] == "ok", res["error"]
    clips = res["datos"]["clips"]
    assert len(clips) == 1
    c = clips[0]
    assert c["id"] == "T1"
    assert c["inicio"] == 7.5 and c["fin"] == 25.5
    assert c["puntuacion"] is None and c["gancho"] is None
    assert c["encuadre"] == "centrado"
    ancho, alto, dur = sondear(carpeta / c["archivo"])
    assert (ancho, alto) == (1080, 1920)
    assert abs(dur - 18.0) < 0.3, dur
    assert len(list((carpeta / "salida").glob("*.mp4"))) == 1


def test_tramo_ignora_max_clips_min_s_y_max_s(lanzar):
    """Las opciones de búsqueda no cuentan con tramo (ni se validan): sale un solo clip con ese tramo."""
    _, proc, res = lanzar({"tramo": {"inicio": 0, "fin": 10}, "max_clips": 5, "min_s": 30, "max_s": 2})
    assert res["estado"] == "ok", res["error"]
    assert [(c["id"], c["inicio"], c["fin"]) for c in res["datos"]["clips"]] == [("T1", 0, 10)]


def test_tramo_hasta_el_final_con_holgura(lanzar):
    _, proc, res = lanzar({"tramo": {"inicio": 30, "fin": BRUTO_S + 0.005}})
    assert res["estado"] == "ok", res["error"]
    assert res["datos"]["clips"][0]["fin"] <= BRUTO_S + 0.01


def test_tramo_sin_palabras_tambien_vale(lanzar):
    """Ampliar un clip no depende de que haya voz: con transcripción vacía se corta igual."""
    _, proc, res = lanzar({"tramo": {"inicio": 5, "fin": 15}}, palabras=[])
    assert res["estado"] == "ok", res["error"]


@pytest.mark.parametrize("tramo", [
    {"inicio": 30, "fin": BRUTO_S + 1},     # pasa del final del bruto
    {"inicio": -1, "fin": 10},              # antes del principio
    {"inicio": 10, "fin": 15},              # 5 s: demasiado corto
    {"inicio": 0, "fin": 7.9},              # justo por debajo de 8 s
])
def test_tramo_fuera_o_de_mala_longitud_da_tramo_invalido(lanzar, tramo):
    carpeta, proc, res = lanzar({"tramo": tramo})
    assert proc.returncode == 1
    assert res["error"]["codigo"] == "tramo_invalido", res["error"]
    assert "tramo" in res["error"]["mensaje"].lower()
    assert not list((carpeta / "salida").glob("*.mp4"))


def test_tramo_demasiado_largo_da_tramo_invalido(crear_trabajo, tmp_path):
    """Más de 90 s: se rechaza antes de leer el vídeo (bruto de 100 s para que no sea por la duración)."""
    hace_falta("ffmpeg", "ffprobe")
    largo = tmp_path / "largo.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=160x90:rate=5:duration=100",
                    "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", str(largo)], check=True)
    tr = tmp_path / "transcripcion.json"
    tr.write_text(json.dumps({"palabras": []}), encoding="utf-8")
    entrada = crear_trabajo("recortar", {"video": largo, "transcripcion": tr}, {"tramo": {"inicio": 0, "fin": 95}})
    proc, res = ejecutar_motor("recortar", entrada, SIN_CARA)
    assert res["error"]["codigo"] == "tramo_invalido", res["error"]
    assert "90" in res["error"]["mensaje"]


@pytest.mark.parametrize("tramo", [
    [5, 20],
    "5-20",
    None,
    {"inicio": 5},
    {"fin": 20},
    {"inicio": "5", "fin": 20},
    {"inicio": True, "fin": 20},
    {"inicio": 5, "fin": float("inf")},
    {"inicio": 20, "fin": 5},
    {"inicio": 5, "fin": 5},
    {"inicio": 5, "fin": 20, "otro": 1},
])
def test_tramo_con_mala_forma_da_tramo_invalido(lanzar, tramo):
    _, proc, res = lanzar({"tramo": tramo})
    assert proc.returncode == 1
    assert res["error"]["codigo"] == "tramo_invalido", res["error"]
