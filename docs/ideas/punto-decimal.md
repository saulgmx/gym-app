# Punto decimal en toda la app

**Estado:** decidido por el dueño del producto el 14-dic-2026 (spec 010 T22), sin spec.

## Contexto

- El banner de sugerencia y "Hoy subes" escriben los pesos con punto ("62.5 kg"; spec 010 §6.2 y AC-21, RN-PRG-17).
- La tabla de series, la columna "Anterior" y el detalle del historial escriben coma ("62,5"): `formatNumber` de `training/ui/format.ts` ("Decimal comma, as typed").
- En México el separador decimal es el punto. El dueño del producto eligió el punto para toda la app.

## Cuando toque

Una spec pequeña de `training` (vía ligera si cumple sus condiciones):

- Revisar qué escribe el teclado decimal del iPhone en el campo de kilos y que el parseo acepte punto y coma (RN-TRN-04), antes de cambiar el formato de salida.
- `formatNumber` pasa a punto; sus pruebas, las de `SetRow`, el historial y los E2E que esperan "62,5" (por ejemplo, `tests/e2e/session.spec.ts` y `progression.spec.ts`) se cambian primero, en rojo.
- El CSV (spec 008) no cambia: `data/domain/csv.ts` ya escribe los números con `String(v)`, con punto.
- Al terminar, borrar este archivo.
