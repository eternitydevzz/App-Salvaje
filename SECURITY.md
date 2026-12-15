# Seguridad

## Cómo avisar de un fallo

Si encuentras un fallo de seguridad, **no abras una issue pública**.
Avísanos en privado desde la pestaña **Security → Report a vulnerability** de este repositorio
(GitHub Private Vulnerability Reporting).

Cuéntanos qué has visto, cómo reproducirlo y qué versión o commit usas.
Respondemos en cuanto podamos y te avisamos cuando esté arreglado.

## Alcance

- La app solo escucha en `127.0.0.1` y guarda las claves cifradas; la clave maestra vive en el llavero de macOS.
- Nunca subas claves, bases de datos (`datos/`) ni vídeos de clientes en una issue o un pull request.
