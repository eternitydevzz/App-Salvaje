#!/bin/zsh
# Pruebas del motor sin gasto: no llama a ScrapeCreators ni a Codex, no gasta imágenes ni créditos y no toca datos/.
#   mac/motor/pruebas/correr.sh            todas
#   mac/motor/pruebas/correr.sh bajar      solo las que contienen "bajar" en el nombre
# Usa respuestas guardadas (scrapecreators/*.json, codex/*/codex.log; en codex/*/origen pone si son reales o sintéticas)
# y una marca de prueba con imágenes lisas (datos/). Cada prueba corre en una carpeta temporal que se borra al final.
set -u
SH="${0:A:h:h}/carrusel.sh"           # el motor de Mac (mac/motor/carrusel.sh)
MOTOR="${0:A:h:h:h:h}/motor"; AQUI="$MOTOR/pruebas"   # lo común: ficha.py, prompts y los datos de prueba (compartidos con Windows)
FILTRO="${1:-}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
PASAN=0; FALLAN=(); SALIDA=""; RC=0

# carpeta de datos nueva para cada prueba (DATOS, PERFIL y GEN propios)
preparar() {
  D="$TMP/$1"; rm -rf "$D"; cp -R "$AQUI/datos" "$D"; P="$D/perfiles/prueba"
  mkdir -p "$P/virales" "$P/salida" "$D/gen"
  # la ruta del original en las fichas apunta a la carpeta temporal
  for f in "$P"/fichas/*.md; do sed -i '' "s|VIRALES/|$P/virales/|" "$f"; done
}
motor() { SALIDA="$(DATOS="$D" PERFIL=prueba GEN="$D/gen" zsh "$SH" "$@" 2>&1)"; RC=$?; }
original() {  # <nombre> <N>: slides del original hechos con la imagen de prueba
  mkdir -p "$P/virales/$1"; local k; for k in $(seq 1 $2); do cp "$AQUI/slide_prueba.jpg" "$P/virales/$1/slide_$(printf %02d $k).jpg"; done
}
codex() {  # <caso>: Codex simulado con su log y sus imágenes (lisas, de colores distintos, en orden de creación)
  export CODEX_SIMULADO="$AQUI/codex/$1/codex.log"
  local sid=$(sed 's/\x1b\[[0-9;]*m//g' "$CODEX_SIMULADO" | grep -m1 "session id:" | awk '{print $3}') k
  local n=$(cat "$AQUI/codex/$1/imagenes"); [ -n "$sid" ] || sid=sin_sesion
  mkdir -p "$D/gen/$sid"
  for (( k = 1; k <= n; k++ )); do  # no seq: en Mac "seq 1 0" cuenta hacia atrás y daba 2 imágenes
    ffmpeg -loglevel error -y -f lavfi -i "color=c=0x$(printf '%02x%02x%02x' $(((k*29)%256)) 90 $(((250-k*23)%256))):s=1080x1350" -frames:v 1 "$D/gen/$sid/img_$k.png"
    touch -t "2026010112$(printf %02d $k)" "$D/gen/$sid/img_$k.png"
  done
  # codex/<caso>/rota: número de la imagen que llega rota (no es una imagen)
  if [ -f "$AQUI/codex/$1/rota" ]; then k=$(cat "$AQUI/codex/$1/rota"); echo "no es una imagen" > "$D/gen/$sid/img_$k.png"; touch -t "2026010112$(printf %02d $k)" "$D/gen/$sid/img_$k.png"; fi
}
slides() { ls "$P/salida/$1" 2>/dev/null | grep -cE '^[0-9]+\.png$'; }
igual() { cmp -s "$1" "$2"; }

prueba() {  # <nombre> <qué se espera> <función>
  [ -n "$FILTRO" ] && [[ "$1" != *"$FILTRO"* ]] && return
  unset CODEX_SIMULADO; SALIDA=""; RC=0; preparar "$1"
  if "$3"; then PASAN=$((PASAN+1)); print -P "%F{green}PASA%f  $1"
  else FALLAN+=("$1"); print -P "%F{red}FALLA%f $1 — se espera: $2"; print "      salida (código $RC): ${${SALIDA//$'\n'/ · }[1,300]}"; fi
}

# ---------- descarga (fase 1) ----------
bajar() { SC_RESPUESTA="$1" SC_SIN_IMAGENES=1 motor bajar "${2:-https://www.instagram.com/p/PRUEBA/}" orig; }
p_bajar_videos() { bajar "$AQUI/scrapecreators/carrusel_con_videos.json"; [ $RC -eq 0 ] && [ "$(ls $P/virales/orig | grep -c '^slide_.*\.jpg$')" -eq 6 ] && [ -f "$P/virales/orig/slide_06.jpg" ]; }
p_bajar_guarda_videos() { bajar "$AQUI/scrapecreators/carrusel_con_videos.json"; [ $RC -eq 0 ] && [ -f "$P/virales/orig/slide_02.mp4" ] && [ -f "$P/virales/orig/slide_03.mp4" ] && [ -f "$P/virales/orig/slide_05.mp4" ] && [ "$(ls $P/virales/orig | grep -c '\.mp4$')" -eq 3 ]; }
p_bajar_aviso_videos() { bajar "$AQUI/scrapecreators/carrusel_con_videos.json"; [ $RC -eq 0 ] && [[ "$SALIDA" == *AVISO_VIDEOS* ]] && grep -q AVISO_VIDEOS "$P/virales/orig/info.txt"; }
p_bajar_fotos_sin_aviso() { bajar "$AQUI/scrapecreators/carrusel_solo_fotos.json"; [ $RC -eq 0 ] && [[ "$SALIDA" != *AVISO_VIDEOS* ]]; }
p_bajar_fotos() { bajar "$AQUI/scrapecreators/carrusel_solo_fotos.json"; [ $RC -eq 0 ] && [ "$(ls $P/virales/orig | grep -c '^slide_.*\.jpg$')" -eq 7 ]; }
p_bajar_foto_suelta() { bajar "$AQUI/scrapecreators/foto_suelta.json"; [ $RC -eq 6 ] && [[ "$SALIDA" == *NO_ES_CARRUSEL* ]] && [ "$(ls $P/virales/orig 2>/dev/null | grep -c '^slide_')" -eq 0 ]; }
p_bajar_reel() { bajar "$AQUI/scrapecreators/reel.json" "https://www.instagram.com/reel/PRUEBA/"; [ $RC -eq 6 ] && [[ "$SALIDA" == *NO_ES_CARRUSEL* ]] && [ ! -e "$P/virales/orig" ]; }
p_bajar_error_api() { echo '{"success":false,"error":"Post no encontrado"}' > "$D/r.json"; bajar "$D/r.json"; [ $RC -ne 0 ] && [[ "$SALIDA" == *"no devolvió"* ]]; }
p_bajar_slide_sin_imagen() {  # un slide sin imagen: se para, no deja un carrusel a medias
  python3 - "$AQUI/scrapecreators/carrusel_con_videos.json" "$D/r.json" <<'PY'
import json,sys
d=json.load(open(sys.argv[1])); m=(d.get("data") or d)["xdt_shortcode_media"]
n=m["edge_sidecar_to_children"]["edges"][3]["node"]; n.pop("display_resources",None); n.pop("display_url",None)
json.dump(d,open(sys.argv[2],"w"))
PY
  bajar "$D/r.json"; [ $RC -ne 0 ] && [[ "$SALIDA" == *FALTA_SLIDE* ]] && [ ! -e "$P/virales/orig" ]
}
fallo_en_slide_3() {  # imágenes locales (sin red) y la del slide 3 no existe: la descarga falla a mitad
  python3 - "$AQUI/scrapecreators/carrusel_con_videos.json" "$D/r.json" "$AQUI/slide_prueba.jpg" <<'PY'
import json,sys
d=json.load(open(sys.argv[1])); m=(d.get("data") or d)["xdt_shortcode_media"]
for k,e in enumerate(m["edge_sidecar_to_children"]["edges"],1):
    n=e["node"]; n.pop("display_resources",None); n["display_url"]="file://"+(sys.argv[3] if k!=3 else "/no/existe.jpg")
json.dump(d,open(sys.argv[2],"w"))
PY
  SC_RESPUESTA="$D/r.json" motor bajar https://www.instagram.com/p/PRUEBA/ orig
}
p_bajar_falla_a_mitad() { fallo_en_slide_3; [ $RC -ne 0 ] && [[ "$SALIDA" == *FALLO_DESCARGA* ]] && [ ! -e "$P/virales/orig" ] && [ ! -e "$P/virales/orig.bajando" ]; }
p_bajar_reintento() { fallo_en_slide_3; bajar "$AQUI/scrapecreators/carrusel_con_videos.json"; [ $RC -eq 0 ] && [ "$(ls $P/virales/orig | grep -c '^slide_.*\.jpg$')" -eq 6 ]; }
prueba bajar_carrusel_con_videos "6 de 6 slides (3 de vídeo, con su portada)" p_bajar_videos
prueba bajar_guarda_videos "guarda el vídeo de los 3 slides que lo tienen (slide_02/03/05.mp4)" p_bajar_guarda_videos
prueba bajar_avisa_de_los_videos "avisa de que la portada de un vídeo puede no enseñar nada, también en info.txt" p_bajar_aviso_videos
prueba bajar_solo_fotos_sin_aviso "si no hay vídeos, no avisa" p_bajar_fotos_sin_aviso
prueba bajar_carrusel_solo_fotos "7 de 7 slides" p_bajar_fotos
prueba bajar_foto_suelta "para con NO_ES_CARRUSEL y no baja nada" p_bajar_foto_suelta
prueba bajar_reel "para con NO_ES_CARRUSEL" p_bajar_reel
prueba bajar_error_de_la_api "para con un mensaje (antes terminaba como si hubiera ido bien)" p_bajar_error_api
prueba bajar_slide_sin_imagen "para sin dejar un carrusel a medias" p_bajar_slide_sin_imagen
prueba bajar_falla_una_imagen_a_mitad "para con FALLO_DESCARGA y no deja nada" p_bajar_falla_a_mitad
prueba bajar_reintento_tras_un_fallo "el segundo intento baja los 6 (antes: \"Ya existe\")" p_bajar_reintento

# ---------- generación (fase 2) ----------
p_gen_normal() { original normal_8 9; codex normal; motor generar normal_8; [ $RC -eq 0 ] && [ "$(slides normal_8)" -eq 8 ]; }
p_gen_rehizo_sin_final() { original con_persona_3 3; codex rehizo_sin_final; motor generar con_persona_3
  [ $RC -eq 4 ] && [ "$(cat $P/salida/con_persona_3/_revisar/pedidas.txt)" = 3 ] && [ "$(ls $P/salida/con_persona_3/_revisar | grep -c '^orden_')" -eq 5 ] && [ "$(slides con_persona_3)" -eq 0 ] && [[ "$SALIDA" == *"Elige en la app"* ]]; }
p_gen_rehizo_con_final() { original con_persona_3 3; codex rehizo_con_final; motor generar con_persona_3
  local o="$P/salida/con_persona_3"; [ $RC -eq 0 ] && [ "$(slides con_persona_3)" -eq 3 ] && igual "$o/_sin_pie/1.png" "$o/_revisar/orden_02.png" && igual "$o/_sin_pie/3.png" "$o/_revisar/orden_05.png"; }
p_gen_final_solo_en_prompt() { original con_persona_3 3; codex final_solo_en_prompt; motor generar con_persona_3; [ $RC -eq 4 ] && [ "$(slides con_persona_3)" -eq 0 ]; }
p_gen_limite() { original con_persona_3 3; codex limite; motor generar con_persona_3; [ $RC -eq 2 ] && [[ "$SALIDA" == *LIMITE_DE_USO* ]]; }
p_gen_sin_sesion() { original con_persona_3 3; codex sin_sesion; motor generar con_persona_3; [ $RC -ne 0 ] && [[ "$SALIDA" == *"sin session id"* ]]; }
p_elegir_mal() { original con_persona_3 3; codex rehizo_sin_final; motor generar con_persona_3; motor elegir con_persona_3 2,9,4; [ $RC -ne 0 ] && [ "$(slides con_persona_3)" -eq 0 ]; }
p_elegir_bien() { original con_persona_3 3; codex rehizo_sin_final; motor generar con_persona_3; motor elegir con_persona_3 2,4,5; [ $RC -eq 0 ] && [ "$(slides con_persona_3)" -eq 3 ]; }
p_gen_imagen_rota() { original normal_8 9; codex normal_imagen_rota; motor generar normal_8; [ $RC -ne 0 ] && [[ "$SALIDA" == *"imagen 3 de Codex no se pudo recortar"* ]]; }
tres_slides() { original con_persona_3 3; codex rehizo_con_final; motor generar con_persona_3; [ $RC -eq 0 ]; }
p_corregir() { tres_slides && codex correccion && motor corregir con_persona_3 2 "sube el texto" && [ $RC -eq 0 ] && [ -f "$P/salida/con_persona_3/_versiones/2_v1.png" ] && ! igual "$P/salida/con_persona_3/_sin_pie/2.png" "$P/salida/con_persona_3/_versiones/2_v1.png"; }
p_corregir_sin_imagen() { tres_slides && codex correccion_sin_imagen; motor corregir con_persona_3 2 "sube el texto"; [ $RC -ne 0 ] && [[ "$SALIDA" == *"FALLO slide 2"* ]]; }
p_corregir_imagen_rota() { tres_slides && codex correccion_imagen_rota; motor corregir con_persona_3 2 "sube el texto"; local o="$P/salida/con_persona_3"
  [ $RC -ne 0 ] && [[ "$SALIDA" == *"se queda como estaba"* ]] && igual "$o/_sin_pie/2.png" "$o/_versiones/2_v1.png" && [ -f "$o/2.png" ]; }
# ---------- rediseño (REDISENO=1): Codex recibe el slide ORIGINAL como referencia ----------
ensayo_corregir() {  # [REDISENO] <slide>: corrige en ensayo (no llama a Codex) y deja el prompt en _correcciones/
  unset CODEX_SIMULADO; export ENSAYO=1; [ "$1" = "rediseno" ] && export REDISENO=1; motor corregir con_persona_3 "${2:-2}" "fondo blanco"; unset ENSAYO REDISENO
}
p_rediseno_adjunta_original() {
  tres_slides && ensayo_corregir rediseno 2; local pr="$P/salida/con_persona_3/_correcciones/slide_2_v1.txt"
  [ $RC -eq 0 ] && [[ "$SALIDA" == *"virales/con_persona_3/slide_02.jpg"* ]] && [[ "$SALIDA" != *"_sin_pie"* ]] && grep -q "mismo diseño que la imagen 1" "$pr" && grep -q "^- titular:" "$pr"
}
p_rediseno_sin_original() { tres_slides && rm "$P/virales/con_persona_3/slide_02.jpg" && ensayo_corregir rediseno 2; [ $RC -ne 0 ] && [[ "$SALIDA" == *"No existe el slide original"* ]]; }
p_corregir_normal_intacto() {  # sin REDISENO, corregir sigue mandando el slide actual y la instrucción de siempre
  tres_slides && ensayo_corregir normal 2; local pr="$P/salida/con_persona_3/_correcciones/slide_2_v1.txt"
  [ $RC -eq 0 ] && [[ "$SALIDA" == *"_sin_pie/2.png"* ]] && grep -q "Edita la imagen 1" "$pr" && ! grep -q "mismo diseño" "$pr"
}
p_rediseno_con_persona() {  # el slide 3 lleva personaje: se añaden las fotos tras la referencia
  tres_slides && ensayo_corregir rediseno 3; local pr="$P/salida/con_persona_3/_correcciones/slide_3_v1.txt"
  [ $RC -eq 0 ] && [[ "$SALIDA" == *"slide_03.jpg"* ]] && [[ "$SALIDA" == *"fotos/"* ]] && grep -q "El personaje es el de la imagen 2" "$pr"
}
p_rediseno_sin_persona() { tres_slides && ensayo_corregir rediseno 2; [[ "$SALIDA" != *"fotos/"* ]] && grep -q "no aparece ninguna persona" "$P/salida/con_persona_3/_correcciones/slide_2_v1.txt"; }
con_original() { perl -0pi -e 's/personaje: no/personaje: original/' "$P/fichas/con_persona_3.md"; }  # el slide 1 lleva a la persona real del original
p_rediseno_persona_original() { tres_slides && con_original && ensayo_corregir rediseno 1; local pr="$P/salida/con_persona_3/_correcciones/slide_1_v1.txt"
  [ $RC -eq 0 ] && [[ "$SALIDA" != *"fotos/"* ]] && grep -q "La persona de la imagen 1 SÍ aparece" "$pr" && ! grep -q "no aparece ninguna persona" "$pr"; }
p_corregir_persona_original() { tres_slides && con_original && ensayo_corregir normal 1; local pr="$P/salida/con_persona_3/_correcciones/slide_1_v1.txt"
  [ $RC -eq 0 ] && [[ "$SALIDA" != *"fotos/"* ]] && grep -q "la persona que sale es la del carrusel original" "$pr" && ! grep -q "fotos del personaje: su cara" "$pr"; }
prueba rediseno_persona_original "con 'personaje: original' no manda las fotos y pide a la persona de la referencia" p_rediseno_persona_original
prueba corregir_persona_original "con 'personaje: original' la corrección normal no manda las fotos del cliente" p_corregir_persona_original
prueba rediseno_adjunta_original "manda el slide original como imagen 1, no el slide actual, y los textos de la ficha" p_rediseno_adjunta_original
prueba rediseno_sin_original "para y dice que falta el slide original" p_rediseno_sin_original
prueba rediseno_con_persona "si el slide lleva personaje, añade sus fotos tras la referencia" p_rediseno_con_persona
prueba rediseno_sin_persona "si no lleva personaje, no manda fotos" p_rediseno_sin_persona
prueba corregir_normal_intacto "sin REDISENO, corregir no cambia" p_corregir_normal_intacto
# ---------- sin pie ni contador (15-10-2026) ----------
mismos_pixeles() { [ "$(ffmpeg -loglevel error -i "$1" -f rawvideo -pix_fmt rgb24 - | md5)" = "$(ffmpeg -loglevel error -i "$2" -f rawvideo -pix_fmt rgb24 - | md5)" ]; }
p_sin_pie() {  # el slide final es la imagen de Codex tal cual: nada encima y sin carpeta de capas
  tres_slides || return 1; local o="$P/salida/con_persona_3" k
  for k in 1 2 3; do mismos_pixeles "$o/$k.png" "$o/_sin_pie/$k.png" || return 1; done
  [ ! -d "$D/capas" ]
}
p_prompt_sin_pie() {  # el prompt ya no habla de la guía de zonas ni de un pie que pongamos nosotros
  tres_slides || return 1; local pr="$P/salida/con_persona_3/_prompt.txt"
  grep -q "Sin pie ni contador" "$pr" && ! grep -qi "guía de zonas\|pondremos nosotros" "$pr"
}
p_reestampar() {  # quita el pie de un slide hecho antes, sin Codex y sin gastar cupo
  tres_slides || return 1; local o="$P/salida/con_persona_3" antes; antes=$(wc -l < "$D/CUPO.csv" 2>/dev/null || echo 0)
  cp "$o/_sin_pie/1.png" "$o/2.png"  # simula un slide 2 que no es su imagen de Codex (p. ej. con el pie viejo)
  motor reestampar con_persona_3 2; [ $RC -eq 0 ] && mismos_pixeles "$o/2.png" "$o/_sin_pie/2.png" && [ "$(wc -l < "$D/CUPO.csv" 2>/dev/null || echo 0)" = "$antes" ]
}
prueba sin_pie "los slides salen como los hizo Codex, sin pie ni contador" p_sin_pie
prueba prompt_sin_pie "el prompt pide sin pie ni contador y no manda guía de zonas" p_prompt_sin_pie
prueba reestampar "quita el pie viejo sin gastar cupo" p_reestampar

# ---------- vídeo de un slide (animar, 15-10-2026) ----------
ajustes_animar() {  # <carrusel> <n>: ajustes cortos (0,5 s a 10 fps) en animar/<carrusel>/slide<n>.json
  mkdir -p "$P/animar/$1"; echo '{"centro":[540,675],"segundos":0.5,"fps":10,"estrella_radio":40,"linea_y":[0,1350],"iconos":[[200,200]]}' > "$P/animar/$1/slide$2.json"
}
fotogramas() { ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=nb_read_frames -of csv=p=0 "$1"; }
p_animar() { tres_slides || return 1; ajustes_animar con_persona_3 1; motor animar con_persona_3 1; [ $RC -eq 0 ] && [ "$(fotogramas "$P/salida/con_persona_3/1.mp4")" = "5" ]; }
p_animar_sin_ajustes() { tres_slides || return 1; motor animar con_persona_3 2; [ $RC -ne 0 ] && [[ "$SALIDA" == *"No existen los ajustes"* ]] && [ ! -f "$P/salida/con_persona_3/2.mp4" ]; }
p_video_viejo() {  # si el slide cambia, su vídeo ya no vale y se borra
  tres_slides || return 1; ajustes_animar con_persona_3 1; motor animar con_persona_3 1; [ -f "$P/salida/con_persona_3/1.mp4" ] || return 1
  motor reestampar con_persona_3 1; [ $RC -eq 0 ] && [ ! -f "$P/salida/con_persona_3/1.mp4" ] && [[ "$SALIDA" == *"Vídeo del slide 1 borrado"* ]]
}
p_animar_cerrado() {  # carrusel cerrado (solo JPG): el vídeo sale con la ubicación y no deja _originales
  local o="$P/salida/cerrado"; mkdir -p "$o"; cp "$AQUI/slide_prueba.jpg" "$o/1.jpg"; ajustes_animar cerrado 1
  motor animar cerrado 1; [ $RC -eq 0 ] && [ -f "$o/1.mp4" ] && [ ! -d "${o}_originales" ] && exiftool -s -GPSLatitude "$o/1.mp4" | grep -q "40 deg"
}
prueba animar "hace el vídeo del slide (5 fotogramas)" p_animar
prueba animar_sin_ajustes "para y dice que faltan los ajustes" p_animar_sin_ajustes
prueba video_viejo "al cambiar el slide se borra su vídeo" p_video_viejo
prueba animar_cerrado "vídeo de un carrusel cerrado: con ubicación y sin _originales" p_animar_cerrado

# ---------- una generación a la vez y la app ve lo que hace Claude (15-10-2026) ----------
otra_en_curso() {  # <pid>: el carrusel "otro" tiene una generación en marcha lanzada por ese proceso
  mkdir -p "$P/salida/otro"; echo "{\"estado\": \"en_curso\", \"orden\": [\"generar\", \"otro\"], \"inicio\": \"2026-10-15T10:00:00.000Z\", \"salida\": \"\", \"pid\": $1}" > "$P/salida/otro/_estado.json"
}
p_ocupado() { original con_persona_3 3; codex rehizo_con_final; otra_en_curso $$; motor generar con_persona_3
  [ $RC -eq 7 ] && [[ "$SALIDA" == *"OCUPADO"*"otro"* ]] && [ ! -f "$P/salida/con_persona_3/_estado.json" ] && [ "$(slides con_persona_3)" -eq 0 ]; }
p_ocupado_muerto() { original con_persona_3 3; codex rehizo_con_final; otra_en_curso 999999; motor generar con_persona_3; [ $RC -eq 0 ] && [ "$(slides con_persona_3)" -eq 3 ]; }
p_estado_para_la_app() {  # sin la app (Claude), el motor deja el mismo estado que deja ella
  tres_slides || return 1; local e="$P/salida/con_persona_3/_estado.json"
  [ "$(cat "$e.fin")" = "0" ] && grep -q "OK carrusel con_persona_3" "$e.log" && [[ "$SALIDA" == *"OK carrusel con_persona_3"* ]] \
    && python3 -c "import json,sys;e=json.load(open(sys.argv[1]));sys.exit(0 if e['estado']=='en_curso' and e['orden']==['generar','con_persona_3'] and isinstance(e['pid'],int) and e['lanzada_por']=='claude' else 1)" "$e"
}
p_con_la_app() {  # lanzada por la app (CCP_ESTADO), el estado lo lleva la app: el motor no escribe el suyo
  original con_persona_3 3; codex rehizo_con_final; SALIDA="$(CCP_ESTADO="$D/estado_app.json" DATOS="$D" PERFIL=prueba GEN="$D/gen" zsh "$SH" generar con_persona_3 2>&1)"; RC=$?
  [ $RC -eq 0 ] && [ ! -f "$P/salida/con_persona_3/_estado.json" ]
}
prueba ocupado "no genera si otra generación sigue en marcha" p_ocupado
prueba ocupado_muerto "una generación que murió no bloquea" p_ocupado_muerto
prueba estado_para_la_app "sin la app, deja el estado que lee la app" p_estado_para_la_app
prueba con_la_app "con la app, no escribe su propio estado" p_con_la_app
prueba generar_normal "8 slides (log real del #12)" p_gen_normal
prueba generar_imagen_rota "para diciendo qué imagen falló (antes, sin mensaje)" p_gen_imagen_rota
prueba corregir_normal "corrige el slide 2 y guarda la versión anterior" p_corregir
prueba corregir_sin_imagen "para con FALLO slide 2" p_corregir_sin_imagen
prueba corregir_imagen_rota "para, lo dice y deja el slide como estaba (antes respondía OK)" p_corregir_imagen_rota
prueba generar_codex_rehizo_sin_final "para con código 4 y deja las 5 imágenes para elegir (log real de Marco)" p_gen_rehizo_sin_final
prueba generar_codex_rehizo_con_final "coloca solas las imágenes 2, 4 y 5" p_gen_rehizo_con_final
prueba generar_final_solo_en_el_prompt "no elige nada solo: el FINAL del prompt no es la respuesta de Codex" p_gen_final_solo_en_prompt
prueba generar_limite_de_uso "para con código 2 y LIMITE_DE_USO" p_gen_limite
prueba generar_sin_sesion "para con un mensaje" p_gen_sin_sesion
prueba elegir_numeros_malos "rechaza 2,9,4 sin tocar nada" p_elegir_mal
prueba elegir_2_4_5 "3 slides elegidos" p_elegir_bien

# ---------- ficha y cifras (perfiles nuevos) ----------
ficha_ia_con() {  # el original se baja con la respuesta guardada (trae el pie del post en info.txt, como en la app)
  SC_RESPUESTA="$AQUI/scrapecreators/carrusel_con_videos.json" SC_SIN_IMAGENES=1 motor bajar https://www.instagram.com/p/PRUEBA/ marco_prueba_real; CLAUDE_SIMULADO="$AQUI/claude/$1/respuesta.txt" motor ficha_ia marco_prueba_real; }
p_ficha_texto() { ficha_ia_con ficha_con_texto; [ $RC -eq 0 ] && grep -q "1.2B a week" "$P/virales/marco_prueba_real/texto_original.md" && ! grep -q "TEXTO DEL ORIGINAL" "$P/fichas/marco_prueba_real.md"; }
p_cifras_con_texto() { ficha_ia_con ficha_con_texto; motor comprobar marco_prueba_real; [ $RC -eq 0 ]; }
p_cifras_sin_texto() { ficha_ia_con ficha_sin_texto; motor comprobar marco_prueba_real; [ $RC -ne 0 ] && [[ "$SALIDA" == *"no aparece en el carrusel original"* ]]; }
p_ruta_del_original() { ficha_ia_con ficha_con_texto; grep -q "^viral: $P/virales/marco_prueba_real$" "$P/fichas/marco_prueba_real.md"; }
p_cifra_inventada() { ficha_ia_con ficha_con_texto; sed -i '' 's/Un fundador llegó a \$10K al mes en 3 semanas/Un fundador llegó a $25K al mes en 3 semanas/' "$P/fichas/marco_prueba_real.md"; motor comprobar marco_prueba_real; [ $RC -ne 0 ] && [[ "$SALIDA" == *"25K"* ]]; }
p_mismo_valor() { python3 -c "import sys; sys.path.insert(0,'$MOTOR'); import ficha as f; v=f.valores; sys.exit(0 if v('1.2B')==v('1.200 millones')==v('1.2 billion')==v('1.200 M') and v('10K')==v('10,000') and v('1.2B')!=v('1.3B') else 1)"; }
prueba ficha_ia_guarda_el_texto_del_original "texto_original.md junto al original y la ficha sin esa sección" p_ficha_texto
prueba cifras_del_original_por_su_valor "las 6 cifras de Marco (1.2B → 1.200 millones, 10K, 10,000, 29) se dan por buenas" p_cifras_con_texto
prueba cifras_sin_texto_del_original "sin el texto del original, se rechazan (lo que les pasaba a los perfiles nuevos)" p_cifras_sin_texto
prueba ficha_ia_pone_la_ruta_del_original "la ficha apunta a su original aunque Claude escriba otra ruta" p_ruta_del_original
prueba cifra_inventada "una cifra que no está en el original se sigue frenando" p_cifra_inventada
prueba cifras_mismo_valor "1.2B = 1.2 billion = 1.200 millones = 1.200 M; 10K = 10,000; 1.2B ≠ 1.3B" p_mismo_valor

# ---------- descripción: cada cliente con su marca ----------
p_desc_marca() { original con_persona_3 3; SALIDA="$(DATOS="$D" DATOS_PERFIL="$P" python3 "$MOTOR/ficha.py" prompt_descripcion "$P/fichas/con_persona_3.md" "$D/desc.txt" 2>&1)"; RC=$?
  [ $RC -eq 0 ] && grep -q "Marca de prueba del comando" "$D/desc.txt" && ! grep -qi "sistemas de AI a empresas en USA" "$D/desc.txt"; }
p_prompts_sin_marca_fija() { ! grep -il "sistemas de AI a empresas\|fernandoews\|Fernando News" "$MOTOR"/PROMPT_*.txt; }
prueba descripcion_con_el_angulo_del_cliente "el prompt lleva el ángulo de este cliente y no el de Fernando" p_desc_marca
prueba prompts_sin_marca_fija "ningún prompt lleva escrita la marca de Fernando" p_prompts_sin_marca_fija

# ---------- personaje (fase 3) ----------
fotos() { sed -i '' "s|^fotos: .*|fotos: $1|" "$P/marca/marca.txt"; }
prompt_de() { original "$1" 3; SALIDA="$(DATOS="$D" DATOS_PERFIL="$P" python3 "$MOTOR/ficha.py" prompt "$P/fichas/$1.md" "$D/prompt.txt" 1 2>&1)"; RC=$?; [ $RC -eq 0 ]; }
p_sin_cliente() { original sin_persona_3 3; motor comprobar sin_persona_3; [ $RC -ne 0 ] && [[ "$SALIDA" == *"ningún slide"* ]]; }
p_mascota() { prompt_de con_persona_3 && ! grep -q "La mascota o la persona del original tampoco aparecen" "$D/prompt.txt" && grep -q "se queda como en el original, sin la cara de nadie" "$D/prompt.txt"; }
p_cliente_al_final() { original con_persona_3 3; motor comprobar con_persona_3; [ $RC -eq 0 ]; }
p_regla_ficha() { grep -q 'Si el original no lleva a ninguna persona en ningún slide, pon "si" en el último slide' "$MOTOR/PROMPT_FICHA.txt"; }
p_una_foto() { fotos "fotos/personaje_1.jpg"; prompt_de con_persona_3 && grep -q "la foto 1" "$D/prompt.txt" && ! grep -q "las fotos 1" "$D/prompt.txt"; }
p_tres_fotos() { fotos "fotos/personaje_1.jpg, fotos/personaje_2.jpg, fotos/personaje_3.jpg"; prompt_de con_persona_3 && grep -q "las fotos 1, 2 y 3" "$D/prompt.txt"; }
claro() {  # <sello>: ficha de fondo claro con la casilla sello que se pida, y su prompt
  original con_persona_3 3; { printf 'estilo: claro\nsello: %s\n' "$1"; cat "$P/fichas/con_persona_3.md"; } > "$P/fichas/claro.md"
  SALIDA="$(DATOS="$D" DATOS_PERFIL="$P" python3 "$MOTOR/ficha.py" prompt "$P/fichas/claro.md" "$D/prompt.txt" 1 2>&1)"; RC=$?; [ $RC -eq 0 ]; }
p_claro_con_sello() { claro si && grep -q 'una pastilla pequeña con el texto "@marca.prueba"' "$D/prompt.txt" && ! grep -qi "vóxel" "$D/prompt.txt"; }
p_claro_sin_sello() { claro no && grep -q "Ningún @ ni logo de cuenta" "$D/prompt.txt" && ! grep -q "pastilla" "$D/prompt.txt" && ! grep -q "{SELLO}" "$D/prompt.txt"; }
p_ficha_original() { original con_persona_3 3; con_original && motor comprobar con_persona_3; [ $RC -eq 0 ]; }
p_prompt_original() { con_original && prompt_de con_persona_3 && grep -q "La persona del slide original SÍ aparece" "$D/prompt.txt"; }
prueba ficha_con_persona_original "la comprobación acepta 'personaje: original'" p_ficha_original
prueba prompt_persona_original "con 'personaje: original' pide a la persona del original, no la del cliente" p_prompt_original
prueba ficha_sin_el_cliente_en_ningun_slide "la comprobación frena: el cliente tiene que salir al menos al final" p_sin_cliente
prueba prompt_la_mascota_se_queda "la mascota se queda como en el original, sin la cara de nadie" p_mascota
prueba ficha_con_el_cliente_en_el_ultimo "la comprobación la da por buena" p_cliente_al_final
prueba regla_de_la_ficha_ia "el prompt de la ficha pide al cliente en el último si el original no lleva a nadie" p_regla_ficha
prueba prompt_con_1_foto "habla de 'la foto 1'" p_una_foto
prueba prompt_con_3_fotos "habla de 'las fotos 1, 2 y 3'" p_tres_fotos
p_cuatro_fotos() { fotos "fotos/personaje_1.jpg, fotos/personaje_2.jpg, fotos/personaje_3.jpg, fotos/personaje_1.jpg"; prompt_de con_persona_3 && grep -q "las fotos 1, 2, 3 y 4" "$D/prompt.txt"; }
p_solo_caras() { original con_persona_3 3; { printf 'solo_caras: si\n'; cat "$P/fichas/con_persona_3.md"; } > "$P/fichas/caras.md"
  SALIDA="$(DATOS="$D" DATOS_PERFIL="$P" python3 "$MOTOR/ficha.py" prompt "$P/fichas/caras.md" "$D/prompt.txt" 1 2>&1)"; RC=$?
  [ $RC -eq 0 ] && ! grep -q "referencia de estilo de la marca" "$D/prompt.txt" && ! grep -q "slides del carrusel original" "$D/prompt.txt" && ! grep -q "^- Estilo del original:" "$D/prompt.txt" && grep -q "las únicas imágenes son las fotos de la cara" "$D/prompt.txt" && ! grep -q "parecerse al original" "$D/prompt.txt"; }
corta() {  # ficha de 3 slides con 'prompt: corto' y 'portada: codigo' (el 3, cierre con el personaje)
  original con_persona_3 3; { printf 'prompt: corto\nportada: codigo\n'; sed 's/^idea: Una libreta abierta con una lista./tarjeta: blanca\npastillas: "TAREAS 3" y "TIEMPO 5 min"/' "$P/fichas/con_persona_3.md"; } > "$P/fichas/corto.md"
}
p_prompt_corto() { corta; SALIDA="$(DATOS="$D" DATOS_PERFIL="$P" python3 "$MOTOR/ficha.py" prompt "$P/fichas/corto.md" "$D/prompt.txt" 0 2>&1)"; RC=$?
  [ $RC -eq 0 ] && grep -q "^Genera 2 imágenes" "$D/prompt.txt" && grep -q '"@marca.prueba"' "$D/prompt.txt" && grep -q "tarjeta blanca" "$D/prompt.txt" && ! grep -q "SLIDE 1" "$D/prompt.txt" && ! grep -q "original" "$D/prompt.txt" && [ $(wc -l < "$D/prompt.txt") -lt 40 ]; }
p_montar() { corta; local o="$P/salida/corto"; mkdir -p "$o/_sin_pie"; cp "$AQUI/video_prueba.mp4" "$P/virales/con_persona_3/slide_02.mp4"
  python3 - "$o/_sin_pie" <<'PY'
import sys,subprocess,numpy as np
a=np.zeros((1350,1080,3),np.uint8); a[:]=(237,246,254); a[40:90,60:330]=17; a[150:230,60:700]=17; a[620:1000,60:1020]=255; a[1060:1150,60:500]=255
for n in (2,3): subprocess.run(["ffmpeg","-y","-loglevel","error","-f","rawvideo","-pix_fmt","rgb24","-s","1080x1350","-i","-",f"{sys.argv[1]}/{n}.png"],input=a.tobytes(),check=True)
PY
  cp "$o/_sin_pie/3.png" "$o/3.png"; motor montar corto
  local w=$(sips -g pixelWidth "$o/1.png" 2>/dev/null | awk '/Width/{print $2}') h=$(sips -g pixelHeight "$o/2.png" 2>/dev/null | awk '/Height/{print $2}')
  [ $RC -eq 0 ] && [[ "$SALIDA" == *MONTADO* ]] && [ "$w" = 1080 ] && [ "$h" = 1350 ] && [ -f "$o/2.mp4" ] && [ -f "$o/_hoja.jpg" ] && [[ "$SALIDA" == *"slide 3: cierre"* ]]; }
p_orden() { corta; local f="$P/fichas/corto.md" t2 t3; t2="$(python3 "$MOTOR/ficha.py" campo "$f" 2 titular) $(python3 "$MOTOR/ficha.py" campo "$f" 2 debajo)"; t3="$(python3 "$MOTOR/ficha.py" campo "$f" 3 titular) $(python3 "$MOTOR/ficha.py" campo "$f" 3 debajo)"
  printf 'a\t%s\nb\t%s\n' "$t2" "$t3" | python3 "$MOTOR/ficha.py" orden "$f" 1 >/dev/null || return 1
  SALIDA="$(printf 'a\t%s\nb\t%s\n' "$t3" "$t2" | python3 "$MOTOR/ficha.py" orden "$f" 1)"; [ $? -eq 1 ] && [[ "$SALIDA" == *"el slide 2 parece el 3"* ]]; }
p_casilla_pie() { corta; { printf 'pie: no\n'; cat "$P/fichas/corto.md"; } > "$P/fichas/sinpie.md"; motor comprobar sinpie; [ $RC -eq 0 ]; }
prueba casilla_pie "la casilla 'pie: no' de la cabecera no la frena la lista de palabras prohibidas" p_casilla_pie
prueba orden_de_codex "si Codex devuelve los slides cambiados, avisa cuál parece cuál; si están bien, pasa" p_orden
prueba prompt_corto "con 'prompt: corto' pide 2 imágenes (sin la portada), con el @ y la tarjeta, sin hablar del original y en menos de 40 líneas" p_prompt_corto
prueba montar_carrusel_corto "portada por código, el vídeo del original en la tarjeta (2.mp4), el cierre tal cual y la hoja" p_montar
prueba prompt_con_4_fotos "con 4 fotos habla de 'las fotos 1, 2, 3 y 4'" p_cuatro_fotos
prueba prompt_solo_caras "con 'solo_caras: si' no habla del original ni de referencias de estilo" p_solo_caras
prueba prompt_claro_con_sello "con 'sello: si' pide la pastilla con el @ del cliente y no habla de vóxel" p_claro_con_sello
prueba prompt_claro_sin_sello "sin la casilla, ningún @ ni logo de cuenta" p_claro_sin_sello

# ---------- CTA por código y pie (fase 1 del plan del 03-12-2026) ----------
plantilla() {  # marca/cta_plantilla.png de prueba: fondo claro a la izquierda y una "persona" de ruido a la derecha
  python3 - "$P/marca/cta_plantilla.png" <<'PY'
import sys,subprocess,numpy as np
a=np.zeros((1350,1080,3),np.uint8); a[:]=(237,246,254); a[150:,600:]=np.random.default_rng(1).integers(0,255,(1200,480,3))  # arriba a la derecha, fondo limpio, como la real
subprocess.run(["ffmpeg","-y","-loglevel","error","-f","rawvideo","-pix_fmt","rgb24","-s","1080x1350","-i","-",sys.argv[1]],input=a.tobytes(),check=True)
PY
}
cara_igual() {  # <png>: la zona de la persona (x >= 600) es la de la plantilla, píxel a píxel, y a la izquierda hay texto
  python3 - "$1" "$P/marca/cta_plantilla.png" <<'PY'
import sys,subprocess,numpy as np
l=lambda f: np.frombuffer(subprocess.run(["ffmpeg","-loglevel","error","-i",f,"-f","rawvideo","-pix_fmt","rgb24","-"],capture_output=True,check=True).stdout,np.uint8).reshape(1350,1080,3)
a,b=l(sys.argv[1]),l(sys.argv[2])
sys.exit(0 if np.array_equal(a[:,600:],b[:,600:]) and (a[300:900,58:560].min(2)<60).sum()>2000 else 1)
PY
}
p_cta_cara_igual() { plantilla; local o="$P/salida/con_persona_3"; mkdir -p "$o/_sin_pie"; cp "$P/marca/fotos/$(ls $P/marca/fotos | head -1)" "$o/_sin_pie/3.png"; cp "$o/_sin_pie/3.png" "$D/codex3"
  SALIDA="$(python3 "$MOTOR/montar.py" cta "$P/fichas/con_persona_3.md" "$o" 2>&1)"; RC=$?
  [ $RC -eq 0 ] && cara_igual "$o/3.png" && igual "$o/3.png" "$o/_sin_pie/3.png" && igual "$o/_versiones/3_codex.png" "$D/codex3"; }
pide_cta() { sed -i '' 's/^bandera: no$/bandera: no\
cta_plantilla: si/' "$P/fichas/con_persona_3.md"; }  # la ficha pide el CTA por código
p_gen_cta_codigo() { original con_persona_3 3; plantilla; pide_cta; codex dos_imagenes; motor generar con_persona_3; local o="$P/salida/con_persona_3"
  [ $RC -eq 0 ] && [ "$(slides con_persona_3)" -eq 3 ] && cara_igual "$o/3.png" && grep -q "los 2 slides" "$o/_prompt_enviado.txt" && grep -q "SLIDE 2 de 2" "$o/_prompt_enviado.txt" && ! grep -q "SLIDE 3" "$o/_prompt_enviado.txt"; }
p_gen_sin_plantilla_igual() { original con_persona_3 3; plantilla; codex rehizo_con_final; motor generar con_persona_3; [ $RC -eq 0 ] && grep -q "SLIDE 3 de 3" "$P/salida/con_persona_3/_prompt_enviado.txt"; }
p_elegir_cta() { original con_persona_3 3; plantilla; pide_cta; codex rehizo_sin_final; motor generar con_persona_3
  [ "$(cat $P/salida/con_persona_3/_revisar/pedidas.txt)" = 2 ] || return 1   # la app pide 2, no 3
  motor elegir con_persona_3 2,4
  [ $RC -eq 0 ] && [ "$(slides con_persona_3)" -eq 3 ] && cara_igual "$P/salida/con_persona_3/3.png"; }
p_pie_no_toca() { local o="$P/salida/largo"; mkdir -p "$o/_sin_pie"
  SALIDA="$(python3 - "$MOTOR" "$o" <<'PY'
import sys,numpy as np; sys.path.insert(0,sys.argv[1]); import montar as m
o=sys.argv[2]; a=np.zeros((1350,1080,3),np.float32); a[:]=(237,246,254); a[60:110,60:330]=17; a[150:230,60:700]=17
a[560:1100,140:940]=255; a[1150:1260,100:1000]=255   # tarjeta blanca y pastillas hasta y=1260 (como BINGE)
m.guardar(a,f"{o}/_sin_pie/2.png")
print(m.interior(2,{"tarjeta":"blanca"},o,o,m.pie("@marca.prueba",m.TINTA),mover=False,hay_pie=True))
b=m.leer(f"{o}/2.png"); f=m.fin_pastillas(b)
sys.exit(0 if f is not None and f<=m.LIMITE and np.array_equal(b[:560],a[:560].astype(np.uint8).astype(np.float32)) else 1)
PY
)"; RC=$?; [ $RC -eq 0 ]; }
prueba cta_cara_igual "el CTA por código deja la persona idéntica a la plantilla, escribe el texto y guarda la imagen de Codex" p_cta_cara_igual
prueba generar_cta_por_codigo "con la plantilla pide a Codex 2 de 3 slides y el 3 lo monta el código" p_gen_cta_codigo
prueba generar_sin_cta_plantilla_igual "con la plantilla pero sin 'cta_plantilla: si' en la ficha, todo como antes: pide los 3 slides a Codex" p_gen_sin_plantilla_igual
prueba elegir_con_cta_por_codigo "con la plantilla, elegir pide 2 números y monta el CTA" p_elegir_cta
prueba pie_no_toca_las_pastillas "con el prompt largo, si las pastillas bajan de y=1168 se acorta la tarjeta y lo de arriba no se mueve" p_pie_no_toca

p_video_vertical() { local o="$P/salida/largo" v="$P/virales/largo"; mkdir -p "$o/_sin_pie" "$v"
  ffmpeg -loglevel error -y -f lavfi -i "color=c=red:s=720x900:d=1" -c:v libx264 -pix_fmt yuv420p "$v/slide_02.mp4" || return 1
  ffmpeg -loglevel error -y -f lavfi -i "color=c=red:s=1080x1350" -frames:v 1 "$v/slide_02.jpg" || return 1
  SALIDA="$(python3 - "$MOTOR" "$o" "$v" <<'PY'
import sys,numpy as np; sys.path.insert(0,sys.argv[1]); import montar as m
o,v=sys.argv[2],sys.argv[3]; a=np.zeros((1350,1080,3),np.float32); a[:]=(237,246,254); a[60:110,60:330]=17
a[540:950,140:940]=0   # tarjeta negra ancha (como BINGE 3-5)
m.guardar(a,f"{o}/_sin_pie/2.png")
print(m.interior(2,{"tarjeta":"negra","zona":"0,0,1080,1350"},o,v,m.pie("@marca.prueba",m.TINTA),mover=False,hay_pie=True))
b=m.leer(f"{o}/2.png"); fila=b[745]
rojo=np.where((fila[:,0]>200)&(fila[:,1]<80))[0]; negro=(b[545:945,145:935].max(2)<40).sum()
print(rojo.min(),rojo.max(),negro)
ancho=rojo.max()-rojo.min()+1
sys.exit(0 if negro==0 and 300<ancho<360 and abs((rojo.min()+rojo.max())/2-540)<4 else 1)
PY
)"; RC=$?; [ $RC -eq 0 ]; }
prueba video_vertical_en_recuadro_vertical "un vídeo vertical en una tarjeta ancha va en un recuadro vertical centrado, sin franjas negras" p_video_vertical

# ---------- protecciones (fase 2 del plan del 03-12-2026) ----------
p_gen_cerrado() { original con_persona_3 3; local o="$P/salida/con_persona_3" k; mkdir -p "$o"; for k in 1 2 3; do cp "$AQUI/slide_prueba.jpg" "$o/$k.jpg"; done
  codex normal; motor generar con_persona_3; [ $RC -eq 1 ] && [[ "$SALIDA" == *CERRADO* ]] && ! grep -qs con_persona_3 "$D/CUPO.csv"; }
p_gen_corto_no() { corta; codex normal; motor generar corto; [ $RC -eq 1 ] && [[ "$SALIDA" == *MODO_CORTO* ]] && ! grep -qs corto "$D/CUPO.csv"; }
p_forzar_aviso() { original con_persona_3 3; sed -i '' 's/^tope_imagenes_dia: .*/tope_imagenes_dia: 1/' "$P/marca/marca.txt"; codex rehizo_con_final
  motor generar con_persona_3; [ $RC -eq 3 ] && [[ "$SALIDA" == *SIN_CUPO* ]] || return 1
  codex rehizo_con_final; FORZAR=1 motor generar con_persona_3; [ $RC -eq 0 ] && [[ "$SALIDA" == *AVISO_FORZAR* ]]; }
p_cta_repetida() { original con_persona_3 3; sed 's/^cta: .*/cta: UNICA/' "$P/fichas/con_persona_3.md" > "$P/fichas/otra.md"
  motor comprobar otra; [ $RC -eq 0 ] && [[ "$SALIDA" != *AVISO_CTA* ]] || return 1   # palabra que nadie más usa: sin aviso
  motor comprobar con_persona_3; [ $RC -eq 0 ] && [[ "$SALIDA" == *"AVISO_CTA: la palabra GUIA ya la usan: normal_8, sin_persona_3"* ]]; }
p_cerrar_papelera() { tres_slides || return 1; motor cerrar con_persona_3; local pap=("$D"/_papelera/con_persona_3_*(N))
  [ $RC -eq 0 ] && [ ${#pap} -eq 1 ] && [ -d "$pap[1]/_sin_pie" ] && [ -f "$P/salida/con_persona_3/3.jpg" ] && [ ! -e "$P/salida/con_persona_3/_sin_pie" ]; }
prueba generar_cerrado_no "un carrusel cerrado no se vuelve a generar y no gasta" p_gen_cerrado
prueba generar_corto_no "'prompt: corto' ya no genera y no gasta" p_gen_corto_no
prueba forzar_avisa "sin FORZAR para por cupo; con FORZAR=1 genera y deja AVISO_FORZAR" p_forzar_aviso
prueba cta_repetida_avisa "comprobar avisa si otras fichas usan la misma palabra (sin frenar) y no avisa si es única" p_cta_repetida
prueba cerrar_a_la_papelera "cerrar mueve las carpetas de trabajo a datos/_papelera, no las borra" p_cerrar_papelera

p_claro_corto() { claro si || return 1; sed -i '' 's/^debajo: "Guárdalo y ponlo en marcha hoy mismo."/debajo: ninguno/' "$P/fichas/claro.md"
  SALIDA="$(DATOS="$D" DATOS_PERFIL="$P" python3 "$MOTOR/ficha.py" prompt "$P/fichas/claro.md" "$D/prompt.txt" 1 2>&1)" || return 1; local f="$D/prompt.txt" t
  for t in "titulares resaltados, líneas, botones, números, casillas" "trazo corto azul" '"NEXT:"' "No resumas ni omitas nada de LO FIJO" "Texto en la escena" \
           "salvo los de las herramientas que nombra el guion" "no aparece ninguna persona" "referencia de estilo de la marca (acabado)" "manda la idea"; do
    grep -qF "$t" "$f" || { SALIDA="falta: $t"; return 1; }; done
  ! grep -q "Montserrat" "$f" && ! grep -q "Debajo, en letra más pequeña: ninguno" "$f" && [ $(wc -c < "$f") -lt 7000 ]; }
prueba prompt_claro_corto "el prompt claro corto conserva las 7 reglas recuperadas, la idea manda, sin Montserrat, sin «Debajo: ninguno» y por debajo de 7.000 caracteres" p_claro_corto

p_video_ancho() { local o="$P/salida/largo" v="$P/virales/largo"; mkdir -p "$o/_sin_pie" "$v"
  ffmpeg -loglevel error -y -f lavfi -i "color=c=red:s=720x960:d=1" -c:v libx264 -pix_fmt yuv420p "$v/slide_02.mp4" || return 1
  ffmpeg -loglevel error -y -f lavfi -i "color=c=red:s=1080x1350" -frames:v 1 "$v/slide_02.jpg" || return 1
  SALIDA="$(python3 - "$MOTOR" "$o" "$v" <<'PY'
import sys,numpy as np; sys.path.insert(0,sys.argv[1]); import montar as m
o,v=sys.argv[2],sys.argv[3]; a=np.zeros((1350,1080,3),np.float32); a[:]=(237,246,254); a[60:110,60:330]=17
a[540:950,140:940]=0   # tarjeta negra muy ancha (ig_Df93VSmDn5-)
m.guardar(a,f"{o}/_sin_pie/2.png")
print(m.interior(2,{"tarjeta":"negra","zona":"0,100,1080,800"},o,v,m.pie("@marca.prueba",m.TINTA),mover=False,hay_pie=True))
b=m.leer(f"{o}/2.png"); rojo=np.where((b[745,:,0]>200)&(b[745,:,1]<80))[0]
print(rojo.min(),rojo.max())
sys.exit(0 if rojo.min()<=145 and rojo.max()>=935 else 1)
PY
)"; RC=$?; [ $RC -eq 0 ]; }
prueba video_ancho_llena_la_tarjeta "un vídeo horizontal (zona ancha) llena la tarjeta aunque esta sea aún más ancha: no se estrecha" p_video_ancho

p_cta_tildes() { plantilla; local o="$P/salida/tildes"; mkdir -p "$o"
  { sed '/^## 3$/,$d' "$P/fichas/con_persona_3.md"; printf '## 3\ntitular: "SÍGUEME" / "PARA MÁS" / "NOTICIAS DE AI."\nazul: NOTICIAS DE AI.\ndebajo: "Te cuento lo que pasa en AI."\npersonaje: si\n'; } > "$P/fichas/tildes.md"
  SALIDA="$(python3 "$MOTOR/montar.py" cta "$P/fichas/tildes.md" "$o" 2>&1)" || return 1
  SALIDA="$(python3 - "$MOTOR" "$o/3.png" <<'PY'
import sys,numpy as np; sys.path.insert(0,sys.argv[1]); import montar as m
b=m.leer(sys.argv[2])[280:620,58:560]
azul=((b[...,2]>200)&(b[...,0]<120)).sum(1)>3; negro=(b.max(2)<60).sum(1)>3
ta=np.where(azul)[0].min(); bn=np.where(negro[:ta])[0].max(); print("hueco",ta-bn); sys.exit(0 if ta-bn>=6 else 1)
PY
)"; RC=$?; [ $RC -eq 0 ]; }
prueba cta_tildes_no_pisan "en el CTA, una línea con tildes (SÍGUEME, MÁS) no pisa la siguiente: queda hueco" p_cta_tildes

p_portada_pie() { local o="$P/salida/portada"; mkdir -p "$o/_sin_pie"
  SALIDA="$(python3 - "$MOTOR" "$o" <<'PY'
import sys,numpy as np; sys.path.insert(0,sys.argv[1]); import montar as m
o=sys.argv[2]; r=np.random.default_rng(2)
def portada(franja):
    a=np.zeros((1350,1080,3),np.float32); a[:]=(2,2,3); a[:850]=r.integers(0,255,(850,1080,3))
    if not franja: a[850:1140]=r.integers(0,255,(290,1080,3))
    a[900:960,100:980]=255; a[1140:1195,100:980]=255   # titular blanco hasta y=1195, como ig_Df93VSmDn5-
    m.guardar(a,f"{o}/_sin_pie/1.png"); return a
claro,oscuro=m.pie("@marca.prueba",m.TINTA),m.pie("@marca.prueba",(255,255,255))
portada(True); t1=m.portada_de_codex(o,claro,oscuro); b=m.leer(f"{o}/1.png")
blanco=np.where((b[:,100:980].min(2)>250).sum(1)>400)[0]; pie=(b[1180:1290,380:700].max(2)>200).sum()
ok1="con pie" in t1 and blanco.max()<=m.LIMITE and pie>200
a=portada(False); t2=m.portada_de_codex(o,claro,oscuro)
ok2="SIN pie" in t2 and np.array_equal(m.leer(f"{o}/1.png"),m.leer(f"{o}/_sin_pie/1.png"))
print(t1,"·",t2,"·",blanco.max(),pie); sys.exit(0 if ok1 and ok2 else 1)
PY
)"; RC=$?; [ $RC -eq 0 ]; }
prueba portada_de_codex_con_pie "la portada de Codex lleva pie: si el titular baja de y=1168 sube usando la franja lisa; sin franja, no hay pie y avisa" p_portada_pie

p_portada_video() { local o="$P/salida/pv" v="$P/virales/pv"; mkdir -p "$o/_sin_pie" "$v"
  # original como los de Sebastian: 720x960, franja oscura abajo y contador (pastilla oscura) arriba a la derecha
  local f="drawbox=x=0:y=545:w=720:h=415:color=0x1b1a19:t=fill,drawbox=x=577:y=30:w=108:h=34:color=0x202020:t=fill"
  ffmpeg -loglevel error -y -f lavfi -i "color=c=0xb0a090:s=720x960:d=1" -vf "$f" -c:v libx264 -pix_fmt yuv420p "$v/slide_01.mp4" || return 1
  ffmpeg -loglevel error -y -f lavfi -i "color=c=0xb0a090:s=720x960" -vf "$f,scale=1080:1440" -frames:v 1 "$v/slide_01.jpg" || return 1
  SALIDA="$(python3 - "$MOTOR" "$o" "$v" <<'PY'
import sys,numpy as np; sys.path.insert(0,sys.argv[1]); import montar as m
o,v=sys.argv[2],sys.argv[3]
t=m.portada_video({"titular":'"Investigador de Anthropic dijo:" / "Casi todos estaremos desempleados"',"azul":"desempleados"},o,v,"@marca.prueba",m.pie("@marca.prueba",(255,255,255)))
b=m.leer(f"{o}/1.png"); cont=b[50:90,880:1000].max(2).mean(); blanco=(b[860:1170,100:980].min(2)>230).sum(); azul=((b[860:1170,100:980,2]>200)&(b[860:1170,100:980,0]<80)).sum()
print(t,"· contador",round(float(cont)),"· blanco",blanco,"· azul",azul)
sys.exit(0 if cont>120 and blanco>3000 and azul>800 else 1)
PY
)"; RC=$?; [ $RC -eq 0 ] && [ -f "$P/salida/pv/1.mp4" ]; }
prueba portada_video "'portada: video': el vídeo del original sin su contador, con el titular blanco y la parte azul encima de su franja" p_portada_video

p_cta_fondo() { plantilla; local o="$P/salida/con_persona_3"; mkdir -p "$o/_sin_pie"
  SALIDA="$(python3 - "$MOTOR" "$o" "$P/fichas/con_persona_3.md" <<'PY'
import sys,numpy as np; sys.path.insert(0,sys.argv[1]); import montar as m
o,f=sys.argv[2],sys.argv[3]; pl=m.leer(m.plantilla_cta(o))
def interior(c):
    a=np.zeros((1350,1080,3),np.float32); a[:]=c; a[200:900,100:980]=40; m.guardar(a,f"{o}/_sin_pie/2.png")
interior((220,238,253)); cab,sl=m.leer_ficha(f); t=m.cta(3,sl[3],o,m.plantilla_cta(o)); b=m.leer(f"{o}/3.png")
ok1=np.abs(m.fondo(b)-(220,238,253)).max()<=2 and np.abs(b[:,600:]-pl[:,600:]).mean()<4
interior((20,20,30)); t2=m.cta(3,sl[3],o,m.plantilla_cta(o)); b=m.leer(f"{o}/3.png")
ok2="AVISO" in t2 and np.abs(m.fondo(b)-m.fondo(pl)).max()<=1
print(t,"·",t2); sys.exit(0 if ok1 and ok2 else 1)
PY
)"; RC=$?; [ $RC -eq 0 ]; }
prueba cta_fondo_igual "el fondo del CTA se iguala al de los interiores sin tocar a la persona; con un fondo muy distinto (oscuro) no se toca y avisa" p_cta_fondo

p_cta_pastilla() { local o="$P/salida/con_persona_3"; mkdir -p "$o/_sin_pie"
  SALIDA="$(python3 - "$MOTOR" "$o" "$P/fichas/con_persona_3.md" "$P/marca/cta_plantilla.png" <<'PY'
import sys,numpy as np; sys.path.insert(0,sys.argv[1]); import montar as m
o,f,pp=sys.argv[2],sys.argv[3],sys.argv[4]
pl=np.zeros((1350,1080,3),np.float32); pl[:]=(237,246,254); pl[104:160,69:390]=20; pl[184:192,68:245]=(26,121,251); pl[400:1300,620:1000]=60; m.guardar(pl,pp)
it=np.zeros((1350,1080,3),np.float32); it[:]=(237,246,254); it[31:81,59:326]=20; it[144:156,72:212]=(26,121,251); it[300:900,100:980]=40; m.guardar(it,f"{o}/_sin_pie/2.png")
cab,sl=m.leer_ficha(f); t=m.cta(3,sl[3],o,pp); b=m.leer(f"{o}/3.png")
nueva=(b[35:77,63:322].max(2)<70).mean(); vieja=(b[108:156,330:386].max(2)<70).mean(); raya=((b[146:154,80:205,2]>200)&(b[146:154,80:205,0]<90)).mean()
print(t,"· nueva",round(nueva,2),"vieja",round(vieja,2),"raya",round(raya,2)); sys.exit(0 if nueva>0.9 and vieja<0.05 and raya>0.9 else 1)
PY
)"; RC=$?; [ $RC -eq 0 ]; }
prueba cta_pastilla_como_interiores "la pastilla del @ y la raya azul del CTA pasan al sitio y tamaño de los interiores; las de la plantilla se borran" p_cta_pastilla

p_corregir_sin_persona() {  # personaje: no → sin fotos ni «su cara»; con persona, las fotos siguen
  tres_slides && ensayo_corregir normal 2; local pr="$P/salida/con_persona_3/_correcciones/slide_2_v1.txt"
  [ $RC -eq 0 ] && [[ "$SALIDA" != *"fotos/"* ]] && grep -q "no aparece ninguna persona" "$pr" && grep -q "todo lo que el cambio no nombra" "$pr" && ! grep -q "su cara" "$pr" || return 1
  ensayo_corregir normal 3; [ $RC -eq 0 ] && [[ "$SALIDA" == *"fotos/"* ]] && grep -q "su cara" "$P/salida/con_persona_3/_correcciones/slide_3_v1.txt"; }
prueba corregir_slide_sin_persona "corregir un slide sin persona no manda las fotos ni habla de su cara; uno con persona, sí" p_corregir_sin_persona

print; print "Pasan ${PASAN} · fallan ${#FALLAN}"
[ ${#FALLAN} -eq 0 ]
