#!/bin/zsh
# Maestria Clips · mover la carpeta de datos a otro disco (FR-039, regla 21).
#   mac/mover-datos.sh <carpeta destino>             copia los datos, los comprueba y la app pasa a usar la carpeta nueva
#   mac/mover-datos.sh <carpeta destino> --simular   solo enseña lo que haría
# Hay que cerrar la app antes. El original NO se borra: bórralo tú cuando compruebes que todo funciona.
set -u

SIMULAR=0
DESTINO=""
for opcion in "$@"; do
  case "$opcion" in
    --simular) SIMULAR=1 ;;
    --ayuda|-h) sed -n '2,5p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    -*) echo "Opción desconocida: $opcion (usa --simular o --ayuda)"; exit 2 ;;
    *) [ -z "$DESTINO" ] || { echo "Solo se admite una carpeta destino."; exit 2; }; DESTINO="$opcion" ;;
  esac
done

RAIZ="${MCLIPS_RAIZ:-${0:A:h:h}}"
ARCHIVO_RUTA="$RAIZ/.mclips-datos"
if [ -n "${MCLIPS_DATOS:-}" ]; then ORIGEN="$MCLIPS_DATOS"
elif [ -s "$ARCHIVO_RUTA" ]; then ORIGEN="$(head -n 1 "$ARCHIVO_RUTA")"
else ORIGEN="$RAIZ/datos"; fi
PUERTO="${MCLIPS_PUERTO:-4317}"

echo "Maestria Clips · mover la carpeta de datos"
(( SIMULAR )) && echo "SIMULACIÓN: no se copia nada."

[ -n "$DESTINO" ] || { echo "Falta la carpeta destino. Ejemplo: mac/mover-datos.sh \"/Volumes/Disco/Maestria datos\""; exit 2; }
[[ "$DESTINO" == /* ]] || { echo "La carpeta destino tiene que ser una ruta completa (empieza por /): $DESTINO"; exit 2; }
[ -d "$ORIGEN" ] || { echo "No encuentro la carpeta de datos actual: $ORIGEN"; exit 1; }
ORIGEN="${ORIGEN:a}"
DESTINO="${DESTINO:a}"
case "${DESTINO:A}/" in
  "${ORIGEN:A}"/*) echo "La carpeta destino no puede estar dentro de la carpeta de datos actual ($ORIGEN)."; exit 2 ;;
esac
if [ -e "$DESTINO" ] && [ -n "$(ls -A "$DESTINO" 2>/dev/null)" ]; then
  echo "La carpeta destino ya tiene archivos: $DESTINO. Elige una carpeta vacía o que no exista."; exit 2
fi

# La base de datos no se puede copiar con la app abierta. Como en mac/actualizar.sh, una app ocupada (renderizando)
# puede no contestar a tiempo: también cuenta si algo escucha en el puerto.
if [ "$(curl -s -o /dev/null -m 2 -w '%{http_code}' "http://127.0.0.1:$PUERTO/" 2>/dev/null)" != "000" ] \
  || { command -v lsof >/dev/null 2>&1 && [ -n "$(lsof -nP -t -iTCP:"$PUERTO" -sTCP:LISTEN 2>/dev/null)" ]; }; then
  echo "La app está encendida en http://127.0.0.1:$PUERTO. Ciérrala y vuelve a ejecutar este comando."; exit 1
fi

echo "  Desde: $ORIGEN"
echo "  Hacia: $DESTINO"
if (( SIMULAR )); then
  echo "    [simulación] haría: copiar $ORIGEN a $DESTINO (ditto), comprobar archivos y base de datos"
  echo "    [simulación] haría: guardar $DESTINO en $ARCHIVO_RUTA"
  exit 0
fi

contar() { find "$1" -type f | wc -l | tr -d ' '; }
medir() { find "$1" -type f -exec stat -f %z {} + 2>/dev/null | awk '{s+=$1} END {print s+0}'; }

mkdir -p "$DESTINO" || { echo "No se pudo crear $DESTINO."; exit 1; }
echo "  Copiando…"
ditto "$ORIGEN" "$DESTINO" || { echo "La copia falló. La app sigue usando $ORIGEN; revisa $DESTINO a mano."; exit 1; }

FALLO=""
[ "$(contar "$ORIGEN")" = "$(contar "$DESTINO")" ] || FALLO="no hay los mismos archivos"
[ -n "$FALLO" ] || [ "$(medir "$ORIGEN")" = "$(medir "$DESTINO")" ] || FALLO="los archivos no ocupan lo mismo"
if [ -z "$FALLO" ] && [ -f "$DESTINO/maestria.db" ]; then
  [ "$(sqlite3 "$DESTINO/maestria.db" 'PRAGMA integrity_check' 2>/dev/null)" = "ok" ] || FALLO="la base de datos copiada no está bien"
fi
if [ -n "$FALLO" ]; then
  echo "La comprobación de la copia falló: $FALLO. La app sigue usando $ORIGEN; la copia a medias está en $DESTINO."
  exit 1
fi

print -r -- "$DESTINO" > "$ARCHIVO_RUTA" || { echo "No se pudo guardar la ruta nueva en $ARCHIVO_RUTA."; exit 1; }
echo "  Copia comprobada ($(contar "$DESTINO") archivos). La app usará $DESTINO la próxima vez que la abras con mac/lanzar.sh."
echo "  El original sigue en $ORIGEN. Bórralo tú cuando hayas comprobado que la app funciona con la carpeta nueva."
