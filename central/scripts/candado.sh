#!/usr/bin/env bash
# Candado del Supabase local compartido (oleada 2): los agentes trabajan a la vez, pero la base es una.
# Uso: bash central/scripts/candado.sh <comando…>   (p. ej. bash central/scripts/candado.sh bash -c "supabase db reset && npx vitest run")
# - Espera su turno (hasta MCLIPS_CANDADO_ESPERA segundos, 1200 por defecto), ejecuta el comando y suelta el candado al salir,
#   también si el comando falla o se interrumpe. Devuelve el código del comando (o 75 si no le llegó el turno).
# - Si quien lo tenía murió sin soltarlo (su PID ya no existe), lo toma.
# - Dentro de otro candado (MCLIPS_CANDADO_DENTRO=1) no vuelve a esperar: así un script con candado puede llamar a otro.
set -u

if [ "$#" -eq 0 ]; then
  echo "Uso: candado.sh <comando…>" >&2
  exit 64
fi

if [ "${MCLIPS_CANDADO_DENTRO:-}" = "1" ]; then
  exec "$@"
fi

CANDADO="${MCLIPS_CANDADO:-/tmp/mclips-central.lock}"
ESPERA="${MCLIPS_CANDADO_ESPERA:-1200}"
inicio=$(date +%s)
avisado=0

while ! mkdir "$CANDADO" 2>/dev/null; do
  dueno=$(cat "$CANDADO/pid" 2>/dev/null || true)
  if [ -n "$dueno" ] && ! kill -0 "$dueno" 2>/dev/null; then
    echo "candado: el PID $dueno ya no existe; suelto su candado." >&2
    rm -rf "$CANDADO"
    continue
  fi
  if [ $(( $(date +%s) - inicio )) -ge "$ESPERA" ]; then
    echo "candado: no llegó el turno en ${ESPERA} s (lo tiene el PID ${dueno:-?}: $(cat "$CANDADO/quien" 2>/dev/null))." >&2
    exit 75
  fi
  if [ "$avisado" = "0" ]; then
    echo "candado: Supabase local ocupado por el PID ${dueno:-?} ($(cat "$CANDADO/quien" 2>/dev/null)); espero mi turno…" >&2
    avisado=1
  fi
  sleep 2
done

echo "$$" > "$CANDADO/pid"
echo "$(pwd) · $*" > "$CANDADO/quien"
trap 'rm -rf "$CANDADO"' EXIT
trap 'exit 130' INT TERM

MCLIPS_CANDADO_DENTRO=1 "$@"
