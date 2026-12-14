# Prueba intermitente: AC-26 de la spec 009

**Estado:** fallo encontrado el 14-dic-2026 (PR #111, release `v0.3.0`), sin arreglar.

## Contexto

- `AC-26: al volver a las 18:12:20, "Ya puedes" con "0:40", sin tono y con anuncio`, en `src/app/__tests__/session-rest.test.tsx`, falló una vez en el CI: `Unable to find an accessible element with the role "group" and name "Ya puedes"`. Fue la única de 2019 pruebas.
- El PR #111 no tocaba código (versión, CHANGELOG e índice de specs). La misma prueba pasó en `main` (`d9d8f05`), en local 5 de 5 veces y al volver a correr el job.
- Causa probable: la prueba vuelve a poner la página visible (`setVisibility('visible')`) y busca la tarjeta en el mismo instante, con `getBy*`, sin esperar a que React la dibuje. Con el runner del CI cargado, a veces llega tarde. AC-27, justo debajo, tiene la misma forma.

## Cuando toque

Un PR aparte, solo de pruebas (no sube versión):

- Primero reproducir el fallo de forma estable (por ejemplo, retrasando el efecto que responde a `visibilitychange`) y confirmar que la prueba cae.
- Después esperar el render en AC-26 (y revisar AC-27 y las demás que cambian la visibilidad).
- Si la lección sirve para otras pruebas, pasarla a `guia-de-desarrollo.md`, y borrar este archivo.
