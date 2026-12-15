#!/usr/bin/env bash
# F6 · pasada del MCP remoto contra el Supabase LOCAL, todo dentro del candado (oleada 2):
#   db reset → supabase functions serve mcp (en segundo plano, sin verificar JWT: la clave es mc_live_…) →
#   cli/pruebas/mcp-remoto.test.ts → para el serve. Uso, desde la raíz del repo o del worktree:
#   bash cli/pruebas/mcp-remoto.sh
set -uo pipefail
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

exec bash "$RAIZ/central/scripts/candado.sh" bash -c '
  set -uo pipefail
  RAIZ="$1"
  REGISTRO="$(mktemp -t mclips-mcp-serve)"
  cd "$RAIZ/central" || exit 1
  supabase db reset >/dev/null 2>&1 || { echo "supabase db reset falló" >&2; exit 1; }
  API="$(supabase status -o env | sed -n "s/^API_URL=\"\{0,1\}\([^\"]*\)\"\{0,1\}$/\1/p")"
  supabase functions serve mcp --no-verify-jwt >"$REGISTRO" 2>&1 &
  SERVE=$!
  parar() { kill "$SERVE" 2>/dev/null; wait "$SERVE" 2>/dev/null; }
  trap parar EXIT
  listo=0
  for _ in $(seq 1 90); do
    estado="$(curl -s -o /dev/null -w "%{http_code}" -X POST "$API/functions/v1/mcp" -H "Content-Type: application/json" -d "{}" || true)"
    if [ "$estado" = "401" ]; then listo=1; break; fi
    sleep 1
  done
  if [ "$listo" != "1" ]; then echo "La función mcp no arrancó. Registro:" >&2; cat "$REGISTRO" >&2; exit 1; fi
  cd "$RAIZ/cli" && MCLIPS_MCP_REMOTO_URL="$API" npx vitest run pruebas/mcp-remoto.test.ts
  codigo=$?
  if [ "$codigo" != "0" ]; then echo "--- registro de functions serve ---" >&2; tail -40 "$REGISTRO" >&2; fi
  rm -f "$REGISTRO"
  exit "$codigo"
' _ "$RAIZ"
