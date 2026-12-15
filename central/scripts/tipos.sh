#!/usr/bin/env bash
# Regenera app/src/lib/central/tipos-db.ts desde el Supabase LOCAL (supabase start) y dice si cambió.
#   bash central/scripts/tipos.sh              escribe el archivo si hay diferencias (sale con 0)
#   bash central/scripts/tipos.sh --comprobar  no escribe; sale con 1 si el archivo no está al día
set -euo pipefail

CENTRAL="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DESTINO="$CENTRAL/../app/src/lib/central/tipos-db.ts"
TEMPORAL="$(mktemp)"
trap 'rm -f "$TEMPORAL"' EXIT

{
  echo '// GENERADO por central/scripts/tipos.sh (supabase gen types --lang typescript, local). No editar a mano.'
  supabase gen types --lang typescript --schema public --workdir "$CENTRAL" 2>/dev/null
} > "$TEMPORAL"

if ! grep -q 'export type Database' "$TEMPORAL"; then
  echo "supabase gen types no devolvió tipos: ¿está arrancado el local (supabase start)?" >&2
  exit 2
fi

if [ -f "$DESTINO" ] && cmp -s "$TEMPORAL" "$DESTINO"; then
  echo "tipos-db.ts sin cambios"
  exit 0
fi

if [ "${1:-}" = "--comprobar" ]; then
  echo "tipos-db.ts no está al día: ejecuta bash central/scripts/tipos.sh" >&2
  exit 1
fi

mkdir -p "$(dirname "$DESTINO")"
cp "$TEMPORAL" "$DESTINO"
echo "tipos-db.ts actualizado"
