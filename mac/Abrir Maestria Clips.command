#!/bin/zsh
# Maestria Clips · abrir (doble clic en el Finder: se abre en Terminal).
# Lanza mac/lanzar.sh, que está en esta misma carpeta: arranca la app y abre el navegador.
# La app sigue encendida mientras esta ventana esté abierta; para apagarla, cierra la ventana (o pulsa Control+C).
cd "${0:A:h}" || exit 1
/bin/zsh "${0:A:h}/lanzar.sh" "$@"
estado=$?
if (( estado != 0 )); then
  echo
  echo "No se pudo abrir Maestria Clips (mira los mensajes de arriba). Si es la primera vez, abre antes «Instalar Maestria Clips.command»."
  printf "Pulsa Intro para cerrar esta ventana. "; read -r _ || true; echo
fi
exit $estado
