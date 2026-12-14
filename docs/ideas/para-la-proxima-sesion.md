# "Para la próxima sesión" en el Cierre (RF-24)

**Estado:** pospuesta en la spec 010 (13-dic-2026), decisión 3.

## Contexto

- RF-24 (P1): al cerrar la sesión, un resumen "para la próxima sesión" con la progresión calculada por ejercicio.
- Se quitó del tablero del Cierre en la spec 005 ([`design-cierre.md`](../design-cierre.md) §5) y no tiene diseño elegido, así que no pasa la puerta Spec → Plan.
- La spec 010 ya era la más grande hasta ahora (dominio, prellenado, banner y "Hoy subes"), y RF-24 no bloquea nada: se sacó para no alargarla.
- El contrato de `progression` ya prevé el componente `NextSessionList` (§4), que no se construye en la 010.

## Cuando toque

- Primero el diseño: un tablero del Cierre con la lista, en `design-cierre.md`.
- Después su spec, que usa las sugerencias de la 010 (`getSuggestions` con los `exerciseIds` del workout). Ojo: el Cierre se ve **antes** de guardar, y las sugerencias se calculan solo con sesiones `completed` (RN-TRN-08), así que la spec decide si la lista muestra un cálculo previo con las series de la sesión en curso.
- Al escribir la spec, borrar este archivo y su fila en [`README.md`](README.md).
