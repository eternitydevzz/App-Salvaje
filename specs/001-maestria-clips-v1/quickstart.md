# Guía de validación (quickstart)

Sirve para comprobar, con datos reales, que la v1 funciona. Cada paso queda en Logs.

## Requisitos previos

- Mac con la sesión de Claude iniciada.
- Clave de Zernio y una cuenta de Instagram de prueba conectada a Zernio.
- Clave de ScrapeCreators (uso mínimo).
- Una cuenta de competencia real y un vídeo en bruto real (los aporta el dueño).
- Estilo `reelkit` (ya entregado en `referencias/reelkit/`).

## Escenario 1 · Pasada de punta a punta (Fase D)

1. Instalar en el Mac con `mac/instalar.sh`; abrir la app. **Esperado**: pantalla de bienvenida, sin errores en Logs.
2. Onboarding mínimo: cuenta local, marca, claves (Zernio, ScrapeCreators), cuenta de prueba. **Esperado**: «Conexiones» en verde.
3. Añadir 1 cuenta de competencia y traer sus reels. **Esperado**: lista con vistas y marca de «sobre la media»; gasto de créditos anotado.
4. Transcribir 1 vídeo. **Esperado**: transcripción con tiempos.
5. Extraer la estructura y escribir 1 guion.
6. Subir un bruto, recortar y editar con `reelkit`. **Esperado**: clip 9:16 con subtítulos.
7. Crear 5 versiones. **Esperado**: 5 archivos con huella distinta, en menos de 10 min para 60 s (SC-004).
8. Vista previa y publicar 1 Trial Reel en la cuenta de prueba, con confirmación. **Esperado**: `publicacion` en `publicada`.
9. Esperar 1 h con la app abierta y leer métricas. **Esperado**: fila en `metrica`; si Zernio no da retención, la pantalla dice «no disponible».
10. Revisar Logs: cada paso aparece, los errores se ven con su contador.

## Escenario 2 · Fallo y no reintento

Forzar un fallo de publicación (clave inválida). **Esperado**: estado `fallida`, mensaje en español, ningún reintento solo.

## Escenario 3 · Reanudar tras un cierre

Cerrar la app a mitad de un trabajo. **Esperado**: al abrir, el trabajo aparece como `fallido` con «cierre inesperado» y se puede relanzar.

## Escenario 4 · CLI y MCP

Crear una clave, pedir con `mclips ganadores` y desde Claude por MCP; intentar `publicar` sin token. **Esperado**: lectura correcta; la publicación sin token es rechazada.

## Cómo se corre lo automático

```bash
cd app && npm test            # servidor, base de datos y clientes con respuestas grabadas
python3 -m pytest motores     # motores con sus entradas de ejemplo
```

Detalles de rutas y datos en `contracts/` y `data-model.md`.
