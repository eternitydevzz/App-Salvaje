#!/bin/zsh
# Maestria Clips · instalar (doble clic en el Finder: se abre en Terminal).
# Lanza mac/instalar.sh, que está en esta misma carpeta, y deja la ventana abierta para leer el resultado.
# Acepta las mismas opciones que mac/instalar.sh (--simular, --comprobar, --sin-preguntas, --ayuda).
# Si falta Homebrew, instalar.sh sale con 3 tras dejar su línea oficial en el portapapeles: aquí se abre otra ventana
# de Terminal para pegarla (Homebrew pide la contraseña del Mac y no se puede instalar sin Terminal).
cd "${0:A:h}" || exit 1
/bin/zsh "${0:A:h}/instalar.sh" "$@"
estado=$?
echo
if (( estado == 0 )); then
  echo "Para abrir la app: doble clic en «Abrir Maestria Clips.command» (en esta misma carpeta)."
elif (( estado == 3 )); then
  open -a Terminal "$HOME" 2>/dev/null
  echo "Falta Homebrew. Te he abierto otra ventana de Terminal: pega allí la línea con Cmd+V, pulsa Intro y escribe la contraseña de tu Mac cuando la pida."
  echo "Cuando termine, vuelve a abrir «Instalar Maestria Clips.command»."
else
  echo "La instalación no ha terminado del todo (mira los mensajes de arriba). Puedes volver a abrir este archivo cuando quieras."
fi
printf "Pulsa Intro para cerrar esta ventana. "; read -r _ || true; echo
exit $estado
