# Campos de `SetTable` de menos de 44 px a 320 px

**Estado:** fallo encontrado el 13-dic-2026 (spec 009 T14), sin arreglar.

## Contexto

- A 320 px de ancho, los campos de kilos, repeticiones y RIR de `SetTable` miden 37 × 44 px, en Chromium y en WebKit. P-6 y RNF-05 piden objetivos táctiles de al menos 44 px.
- axe no lo marca: WCAG 2.2 AA (2.5.8) pide 24 px, y la regla de 44 px es del proyecto.
- Ya estaba antes de la spec 009: el bloque de la spec 004 AC-35 a 320 px solo comprueba que nada desborde, no `smallTouchTargets`. La tarjeta de descanso no tiene nada que ver: está en el pie fijo, fuera de la tabla.
- El bloque de la spec 009 AC-29 en `tests/e2e/a11y.spec.ts`, a 320 px, mide solo los botones de la tarjeta por este fallo.

## Cuando toque

Un PR aparte, de `training/ui`:

- Primero la prueba que lo reproduce: `smallTouchTargets` a 320 px en la sesión (spec 004 AC-35), en rojo.
- Después el CSS de `SetTable` (columnas o espaciado), sin desbordar a 320 px.
- Al arreglarlo, quitar la excepción del bloque de la spec 009 AC-29 y borrar este archivo.
