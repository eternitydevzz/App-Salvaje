"""Pruebas de contrato de la F0: migraciones, esquemas de motores y ejemplos."""
import json
import sqlite3
from pathlib import Path

import jsonschema
import pytest

RAIZ = Path(__file__).resolve().parents[2]
MIGRACIONES = RAIZ / "migraciones"
ESQUEMAS = RAIZ / "motores" / "comun" / "esquemas"
EJEMPLOS = RAIZ / "motores" / "comun" / "ejemplos"

TABLAS_ESPERADAS = {
    "persona", "marca", "archivo_marca", "conexion", "ubicacion", "cuenta_social",
    "cuenta_competencia", "video_competencia", "estructura", "guion", "bruto", "clip",
    "estilo", "version", "carrusel", "publicacion", "metrica", "ganador", "trabajo",
    "actividad", "error_app", "clave_cli", "credito_gasto", "migracion",
    "sesion",  # migración 0008 (regla 8 cambiada por el dueño el 12-dic): solo la huella del token
    "edicion", "chat_mensaje",  # migración 0012 (Versiones v2, diseño 2026-12-13 §2)
    "pista_musica",  # migración 0014 (música de la marca, diseño 2026-12-14 parte B)
    "marca_carrusel",  # migración 0016 (carruseles, diseño 2026-12-14)
    "objetivo_mensual",  # migración 0017 (metas del mes, plan Arko)
}
SIN_MARCA = {"persona", "marca", "migracion"}  # ubicacion: marca_id desde la 0005 y persona_id desde la 0018 (FR-040)
SIN_PERSONA = SIN_MARCA


@pytest.fixture()
def bd():
    con = sqlite3.connect(":memory:")
    con.execute("PRAGMA foreign_keys = ON")
    for archivo in sorted(MIGRACIONES.glob("*.sql")):
        con.executescript(archivo.read_text(encoding="utf-8"))
    yield con
    con.close()


def columnas(bd, tabla):
    return {f[1] for f in bd.execute(f"PRAGMA table_info({tabla})")}


def test_existen_todas_las_tablas(bd):
    tablas = {f[0] for f in bd.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")}
    assert tablas == TABLAS_ESPERADAS


def test_tablas_de_negocio_son_v2_ready(bd):
    for t in TABLAS_ESPERADAS - {"migracion"}:
        cols = columnas(bd, t)
        assert {"id", "creado_en", "actualizado_en", "eliminado_en"} <= cols, t
        if t not in SIN_MARCA:
            assert "marca_id" in cols, t
        if t not in SIN_PERSONA:
            assert "persona_id" in cols, t


def test_no_hay_claves_en_claro(bd):
    assert "secreto_cifrado" in columnas(bd, "conexion")
    for t in TABLAS_ESPERADAS:
        cols = columnas(bd, t)
        assert not ({"clave", "contrasena", "token", "api_key"} & cols), t


def test_columnas_de_fr040_y_fr016(bd):
    """0018: ubicacion.persona_id (FR-040); 0019: bruto.guion_id (FR-016). Las dos admiten vacío."""
    for tabla, columna in (("ubicacion", "persona_id"), ("bruto", "guion_id")):
        fila = [f for f in bd.execute(f"PRAGMA table_info({tabla})") if f[1] == columna]
        assert fila and fila[0][3] == 0, (tabla, columna)


def _persona_marca(bd):
    bd.execute("INSERT INTO persona(id,email,hash_contrasena,hash_recuperacion,idioma_interfaz,creado_en,actualizado_en) VALUES('P1','a@b.c','h','r','es','t','t')")
    bd.execute("INSERT INTO marca(id,nombre,idioma_textos,creado_en,actualizado_en) VALUES('M1','Marca','neutro','t','t')")


def test_error_app_cuenta_repeticiones(bd):
    _persona_marca(bd)
    ins = ("INSERT INTO error_app(id,marca_id,persona_id,sitio,texto,veces,primero_en,ultimo_en,creado_en,actualizado_en) "
           "VALUES(?, 'M1','P1','zernio','boom',1,'t','t','t','t')")
    bd.execute(ins, ("E1",))
    with pytest.raises(sqlite3.IntegrityError):
        bd.execute(ins, ("E2",))


def test_trabajo_rechaza_estado_invalido(bd):
    _persona_marca(bd)
    with pytest.raises(sqlite3.IntegrityError):
        bd.execute("INSERT INTO trabajo(id,marca_id,persona_id,tipo,pesado,estado,entrada_json,creado_en,actualizado_en) "
                   "VALUES('T1','M1','P1','x',0,'inventado','{}','t','t')")


def test_foreign_key_exige_marca(bd):
    bd.execute("INSERT INTO persona(id,email,hash_contrasena,hash_recuperacion,idioma_interfaz,creado_en,actualizado_en) VALUES('P1','a@b.c','h','r','es','t','t')")
    with pytest.raises(sqlite3.IntegrityError):
        bd.execute("INSERT INTO cuenta_social(id,marca_id,persona_id,red,usuario,estado,creado_en,actualizado_en) "
                   "VALUES('C1','NOEXISTE','P1','instagram','u','activa','t','t')")


def _clip(bd):
    bd.execute("INSERT INTO bruto(id,marca_id,persona_id,origen,creado_en,actualizado_en) VALUES('B1','M1','P1','archivo','t','t')")
    bd.execute("INSERT INTO clip(id,marca_id,persona_id,bruto_id,inicio_s,fin_s,creado_en,actualizado_en) VALUES('K1','M1','P1','B1',0,30,'t','t')")


def test_edicion_cumple_sus_reglas(bd):
    """Diseño 2026-12-13 §2: número único por clip original; origen y estado cerrados; el clip original existe."""
    _persona_marca(bd)
    _clip(bd)
    ins = ("INSERT INTO edicion(id,marca_id,persona_id,clip_origen_id,numero,carpeta,origen,estado,creado_en,actualizado_en) "
           "VALUES(?,'M1','P1',?,?,'ediciones/x',?,?,'t','t')")
    bd.execute(ins, ("E1", "K1", 1, "estilo", "en_cola"))
    bd.execute(ins, ("E2", "K1", 2, "chat", "hecha"))
    for malo in [("E3", "K1", 1, "estilo", "en_cola"),       # número repetido en el mismo clip
                 ("E4", "K1", 3, "inventado", "en_cola"),    # origen que no existe
                 ("E5", "K1", 4, "chat", "lista"),           # estado que no existe
                 ("E6", "NOEXISTE", 1, "chat", "en_cola")]:  # clip original que no existe
        with pytest.raises(sqlite3.IntegrityError):
            bd.execute(ins, malo)


def test_chat_mensaje_cumple_sus_reglas(bd):
    _persona_marca(bd)
    _clip(bd)
    bd.execute("INSERT INTO edicion(id,marca_id,persona_id,clip_origen_id,numero,carpeta,origen,estado,creado_en,actualizado_en) "
               "VALUES('E1','M1','P1','K1',1,'ediciones/E1','estilo','hecha','t','t')")
    ins = ("INSERT INTO chat_mensaje(id,marca_id,persona_id,clip_origen_id,edicion_base_id,rol,texto,resultado,creado_en,actualizado_en) "
           "VALUES(?,'M1','P1','K1',?,?,'hola',?,'t','t')")
    bd.execute(ins, ("C1", "E1", "persona", None))
    bd.execute(ins, ("C2", "E1", "claude", "no_se_puede"))
    for malo in [("C3", "E1", "sistema", None),      # rol que no existe
                 ("C4", "E1", "claude", "quiza"),    # resultado que no existe
                 ("C5", "NOEXISTE", "persona", None)]:  # edición base que no existe
        with pytest.raises(sqlite3.IntegrityError):
            bd.execute(ins, malo)


def cargar(carpeta, nombre):
    return json.loads((carpeta / nombre).read_text(encoding="utf-8"))


@pytest.mark.parametrize("esquema,ejemplo", [
    ("entrada.schema.json", "entrada.ejemplo.json"),
    ("resultado.schema.json", "resultado.ok.json"),
    ("resultado.schema.json", "resultado.error.json"),
    ("evento.schema.json", "evento.ejemplo.json"),
])
def test_ejemplos_cumplen_su_esquema(esquema, ejemplo):
    jsonschema.validate(cargar(EJEMPLOS, ejemplo), cargar(ESQUEMAS, esquema))


def test_resultado_error_exige_mensaje_para_personas():
    malo = cargar(EJEMPLOS, "resultado.error.json")
    malo["error"] = None
    with pytest.raises(jsonschema.ValidationError):
        jsonschema.validate(malo, cargar(ESQUEMAS, "resultado.schema.json"))


def test_resultado_ok_no_admite_error():
    malo = cargar(EJEMPLOS, "resultado.ok.json")
    malo["error"] = {"codigo": "x", "mensaje": "m", "detalle": "d"}
    with pytest.raises(jsonschema.ValidationError):
        jsonschema.validate(malo, cargar(ESQUEMAS, "resultado.schema.json"))


def test_entrada_rechaza_ruta_absoluta_y_clave():
    esq = cargar(ESQUEMAS, "entrada.schema.json")
    base = cargar(EJEMPLOS, "entrada.ejemplo.json")
    absoluta = json.loads(json.dumps(base))
    absoluta["entradas"]["video"] = "/Users/alguien/v.mp4"
    with pytest.raises(jsonschema.ValidationError):
        jsonschema.validate(absoluta, esq)
    con_clave = json.loads(json.dumps(base))
    con_clave["opciones"]["api_key"] = "secreto"
    with pytest.raises(jsonschema.ValidationError):
        jsonschema.validate(con_clave, esq)


def test_se_puede_volver_a_crear_lo_borrado_logicamente(bd):
    """Un borrado lógico no debe bloquear volver a añadir la misma cuenta, error o email."""
    _persona_marca(bd)
    ins = ("INSERT INTO cuenta_social(id,marca_id,persona_id,red,usuario,estado,creado_en,actualizado_en,eliminado_en) "
           "VALUES(?,'M1','P1','instagram','u','activa','t','t',?)")
    bd.execute(ins, ("C1", "borrada"))
    bd.execute(ins, ("C2", None))  # misma cuenta, la anterior está borrada
    with pytest.raises(sqlite3.IntegrityError):
        bd.execute(ins, ("C3", None))  # dos activas iguales siguen prohibidas
    bd.execute("UPDATE persona SET eliminado_en='borrada' WHERE id='P1'")
    bd.execute("INSERT INTO persona(id,email,hash_contrasena,hash_recuperacion,idioma_interfaz,creado_en,actualizado_en) VALUES('P2','a@b.c','h','r','es','t','t')")


def test_la_migracion_no_se_registra_a_si_misma(bd):
    """El ejecutor de migraciones es quien anota la tabla `migracion`; si lo hace el SQL, chocan."""
    assert bd.execute("SELECT COUNT(*) FROM migracion").fetchone()[0] == 0


def test_esquemas_sin_banderas_inline_que_javascript_no_entiende():
    for f in ESQUEMAS.glob("*.json"):
        assert "(?i)" not in f.read_text(encoding="utf-8"), f.name


def test_clave_cli_tiene_rol_super_admin_por_defecto(bd):
    """Decisión del dueño (2026-12-08): en la v1 toda clave de CLI/MCP es super_admin; los demás roles son de la v2."""
    assert "rol" in columnas(bd, "clave_cli")
    _persona_marca(bd)
    bd.execute("INSERT INTO clave_cli(id,marca_id,persona_id,huella,nombre,creado_en,actualizado_en) VALUES('K1','M1','P1','h','n','t','t')")
    assert bd.execute("SELECT rol FROM clave_cli WHERE id='K1'").fetchone()[0] == "super_admin"
