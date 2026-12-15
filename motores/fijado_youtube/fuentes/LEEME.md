# Fuentes del motor fijado_youtube

- `Inter-400.woff2` e `Inter-700.woff2`: Inter (Rasmus Andersson), licencia SIL Open Font License 1.1 (`OFL-inter.txt`).
  Copiadas del paquete `hyperframes@0.10.10` (`dist/skills/hyperframes/assets/frame-presets/code-editorial/fonts/`).
  Van con `@font-face` y un nombre propio («FijadoInter») para que HyperFrames no pida la fuente a Google Fonts
  (con «Inter» a secas la pide aunque la traiga): el render no abre red (regla 2 de contracts/motores.md).
  SHA-256: 400 `8909904ab6c872eb994093482a88a28eca2cd95912d7b6fecd72103b0dc07edc`,
  700 `6f56409fd3d64bb85f7d070bce20749db2d66b6d63cec586cc22d1c761be2491`.
