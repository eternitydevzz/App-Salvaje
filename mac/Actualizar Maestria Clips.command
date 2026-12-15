#!/bin/zsh
# Maestria Clips · actualizar (doble clic en el Finder: se abre en Terminal).
# Lanza mac/actualizar.sh, que está en esta misma carpeta, y deja la ventana abierta para leer el resultado.
# Acepta las mismas opciones que mac/actualizar.sh (--simular, --ayuda). Cierra la app antes de actualizar.
cd "${0:A:h}" || exit 1
/bin/zsh "${0:A:h}/actualizar.sh" "$@"
estado=$?
echo
if (( estado == 0 )); then
  echo "Para abrir la app: doble clic en «Abrir Maestria Clips.command» (en esta misma carpeta)."
else
  echo "No se ha actualizado (mira los mensajes de arriba). Tus datos no se han tocado."
fi
printf "Pulsa Intro para cerrar esta ventana. "; read -r _ || true; echo
exit $estado
