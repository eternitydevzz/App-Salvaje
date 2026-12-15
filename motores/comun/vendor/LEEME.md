# Archivos de terceros

- `gsap.min.js`: GSAP 3.15.0, la misma versión que antes se pedía a cdn.jsdelivr.net. Licencia estándar «no charge» de GreenSock (https://gsap.com/standard-license); el aviso va dentro del archivo.
  Se mete en línea en las páginas que renderiza HyperFrames (`comun/titulo.py` y `reelkit/kit/engine/build.py`), para que los motores no abran red (regla 2).
  SHA-256: 92bb9a96476f983d212a2bc4f54c889039c1696dd4461d40a736860938570fbb
