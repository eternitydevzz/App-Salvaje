"""F5 (carril B): `opciones.cortes` del motor reelkit.

Los cortes llegan en el reloj del clip (segundos del vídeo de entrada) como [[a, b], …] y se restan de los tramos de
voz ANTES de unirlos: un tramo partido por un corte queda en dos. `segments.json` refleja el resultado y las palabras
que caen dentro de un corte no salen en los subtítulos. Kit falso (no renderiza con HyperFrames) y vídeo sintético.
"""
from __future__ import annotations

import importlib.util
import json
import subprocess

import pytest

from conftest import MOTORES, ejecutar_motor, hace_falta
from test_reelkit import DETECTAR, KIT_FALSO  # noqa: F401 - DETECTAR documenta los tramos: [[0, 4], [5, 9]]


@pytest.fixture(scope="module")
def motor():
    sp = importlib.util.spec_from_file_location("motor_reelkit_cortes", MOTORES / "reelkit" / "ejecutar.py")
    m = importlib.util.module_from_spec(sp)
    sp.loader.exec_module(m)
    return m


@pytest.fixture()
def kit(tmp_path):
    carpeta = tmp_path / "kit"
    carpeta.mkdir()
    (carpeta / "reelkit.py").write_text(DETECTAR + "\nif __name__ == '__main__':\n" +
                                        "\n".join("    " + l for l in KIT_FALSO.strip().splitlines()) + "\n",
                                        encoding="utf-8")
    return carpeta


@pytest.fixture()
def archivos(tmp_path, clip_sintetico):
    spec = tmp_path / "spec.json"
    spec.write_text(json.dumps({"scenes": [], "footage": "assets/talk_tight.mp4"}), encoding="utf-8")
    tr = tmp_path / "transcripcion.json"
    tr.write_text(json.dumps({"palabras": [{"texto": "Hola", "inicio": 0.1, "fin": 0.5},
                                           {"texto": "mundo.", "inicio": 0.6, "fin": 1.0},
                                           {"texto": "Esto", "inicio": 1.2, "fin": 1.6},
                                           {"texto": "sobra.", "inicio": 1.65, "fin": 1.9}]}), encoding="utf-8")
    return {"video": clip_sintetico, "transcripcion": tr, "spec": spec}


def correr(crear_trabajo, archivos, kit, opciones):
    entrada = crear_trabajo("reelkit", archivos, opciones)
    proc, res = ejecutar_motor("reelkit", entrada, {"MCLIPS_REELKIT": str(kit)})
    return entrada.parent / "salida" / "proyecto", proc, res


def duracion(ruta) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(ruta)],
                         capture_output=True, text=True, check=True).stdout
    return float(out.strip())


# ------------------------------------------------------------------ función pura

@pytest.mark.parametrize("cortes, esperado", [
    ([], [[0.0, 4.0], [5.0, 9.0]]),
    ([[1.0, 2.0]], [[0.0, 1.0], [2.0, 4.0], [5.0, 9.0]]),              # dentro de un tramo: lo parte en dos
    ([[4.2, 4.8]], [[0.0, 4.0], [5.0, 9.0]]),                          # en un hueco: no cambia nada
    ([[4.5, 9.5]], [[0.0, 4.0]]),                                      # cubre un tramo entero
    ([[3.0, 6.0]], [[0.0, 3.0], [6.0, 9.0]]),                          # pisa el final de uno y el inicio del otro
    ([[0.0, 0.5], [8.0, 9.0]], [[0.5, 4.0], [5.0, 8.0]]),               # recortar principio y final
    ([[2.0, 3.0], [1.0, 2.5]], [[0.0, 1.0], [3.0, 4.0], [5.0, 9.0]]),   # desordenados y solapados
    ([[1.0, 3.98]], [[0.0, 1.0], [5.0, 9.0]]),                         # no deja migajas de menos de 0,05 s
])
def test_restar_cortes(motor, cortes, esperado):
    assert motor.restar_cortes([[0.0, 4.0], [5.0, 9.0]], cortes) == esperado


@pytest.mark.parametrize("valor", [
    "1-2", {"a": 1}, [1, 2], [[1]], [[1, 2, 3]], [["1", 2]], [[True, 2]], [[2, 1]], [[1, 1]], [[-1, 2]],
    [[1, 10.5]], [[float("nan"), 2]], [[0, 0.1]] * 51,
])
def test_cortes_malos_dan_un_error_claro(motor, valor):
    with pytest.raises(motor.motor.ErrorMotor) as e:
        motor.leer_cortes(valor, 10.0)
    assert e.value.codigo == "cortes_invalidos"
    assert "corte" in e.value.mensaje.lower()


def test_cortes_buenos(motor):
    assert motor.leer_cortes(None, 10.0) == []
    assert motor.leer_cortes([], 10.0) == []
    assert motor.leer_cortes([[1, 2.5], [0, 0.4]], 10.0) == [[1.0, 2.5], [0.0, 0.4]]
    assert motor.leer_cortes([[9, 10.0]], 10.0) == [[9.0, 10.0]]
    assert len(motor.leer_cortes([[0, 0.1]] * 50, 10.0)) == 50


# ------------------------------------------------------------------ motor de punta a punta

def test_sin_cortes_es_identico_a_antes(crear_trabajo, archivos, kit):
    hace_falta("ffmpeg", "ffprobe")
    proyecto, proc, res = correr(crear_trabajo, archivos, kit, {})
    assert res["estado"] == "ok", (proc.stderr, res)
    assert json.loads((proyecto / "segments.json").read_text())["segments"] == [[0.0, 4.0], [5.0, 9.0]]
    proyecto2, _, res2 = correr(crear_trabajo, archivos, kit, {"cortes": []})
    assert res2["estado"] == "ok"
    assert json.loads((proyecto2 / "segments.json").read_text())["segments"] == [[0.0, 4.0], [5.0, 9.0]]


def test_un_corte_dentro_de_un_tramo_lo_parte_y_quita_sus_palabras(crear_trabajo, archivos, kit):
    hace_falta("ffmpeg", "ffprobe")
    proyecto, proc, res = correr(crear_trabajo, archivos, kit, {"cortes": [[1.2, 2.0]], "velocidad": 1.0})
    assert res["estado"] == "ok", (proc.stderr, res)
    assert json.loads((proyecto / "segments.json").read_text())["segments"] == [[0.0, 1.2], [2.0, 4.0], [5.0, 9.0]]
    palabras = [w["text"] for w in json.loads((proyecto / "transcript.json").read_text())["words"]]
    assert palabras == ["Hola", "mundo."]
    assert abs(duracion(entrada_reel(proyecto)) - 7.2) < 0.25


def test_un_corte_que_cubre_un_tramo_entero(crear_trabajo, archivos, kit):
    hace_falta("ffmpeg", "ffprobe")
    proyecto, proc, res = correr(crear_trabajo, archivos, kit, {"cortes": [[4.5, 9.5]], "velocidad": 1.0})
    assert res["estado"] == "ok", (proc.stderr, res)
    assert json.loads((proyecto / "segments.json").read_text())["segments"] == [[0.0, 4.0]]
    assert abs(duracion(entrada_reel(proyecto)) - 4.0) < 0.25


def test_un_corte_en_un_hueco_no_cambia_nada(crear_trabajo, archivos, kit):
    hace_falta("ffmpeg", "ffprobe")
    proyecto, proc, res = correr(crear_trabajo, archivos, kit, {"cortes": [[4.1, 4.9]]})
    assert res["estado"] == "ok", (proc.stderr, res)
    assert json.loads((proyecto / "segments.json").read_text())["segments"] == [[0.0, 4.0], [5.0, 9.0]]


def test_cortar_toda_la_voz_da_sin_voz(crear_trabajo, archivos, kit):
    hace_falta("ffmpeg", "ffprobe")
    _, _, res = correr(crear_trabajo, archivos, kit, {"cortes": [[0, 10]]})
    assert res["estado"] == "error" and res["error"]["codigo"] == "sin_voz", res["error"]


def test_un_corte_fuera_del_clip_da_un_error_de_datos(crear_trabajo, archivos, kit):
    hace_falta("ffmpeg", "ffprobe")
    _, _, res = correr(crear_trabajo, archivos, kit, {"cortes": [[5, 30]]})
    assert res["estado"] == "error" and res["error"]["codigo"] == "cortes_invalidos", res["error"]


def entrada_reel(proyecto):
    return proyecto.parent / "reel.mp4"


def test_palabras_fuera_de_los_tramos_no_salen_en_los_subtitulos(crear_trabajo, archivos, kit):
    """Prueba real del 14-dic (edición 7): «Ok,» (0,15 s, duración 0) caía en el silencio antes del primer tramo de voz,
    no dentro de un corte, y salía como subtítulo al principio con el audio cortado. Solo pasan al kit las palabras que
    tocan algún tramo del montaje (la misma regla que calidad.palabras_montadas)."""
    hace_falta("ffmpeg", "ffprobe")
    archivos["transcripcion"].write_text(json.dumps({"palabras": [
        {"texto": "Hola", "inicio": 0.1, "fin": 0.5},
        {"texto": "cruza", "inicio": 3.8, "fin": 4.3},
        {"texto": "hueco", "inicio": 4.35, "fin": 4.6},
        {"texto": "Ok,", "inicio": 4.7, "fin": 4.7},
        {"texto": "vuelve", "inicio": 5.2, "fin": 5.6}]}), encoding="utf-8")
    proyecto, proc, res = correr(crear_trabajo, archivos, kit, {"velocidad": 1.0})
    assert res["estado"] == "ok", (proc.stderr, res)
    palabras = [w["text"] for w in json.loads((proyecto / "transcript.json").read_text())["words"]]
    assert palabras == ["Hola", "cruza", "vuelve"]
