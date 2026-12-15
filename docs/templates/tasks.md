# Tareas: <nombre de la feature>

**Plan:** `specs/NNN-<feature>/plan.md`

Cada tarea es pequeña (≤ 1-2 h), deja el CI verde y tiene una verificación concreta. Todo comportamiento con ID tiene su tarea de pruebas antes que la de implementación (P-5); una tarea que va sin prueba previa lo declara con su motivo, y en `progression` y `health` no hay excepciones.

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T1 | Escribir pruebas de RN-xxx-01 | `x/domain` | Pruebas fallan (rojo) | AC-1 | C | ☐ |
| T2 | Implementar RN-xxx-01 | `x/domain` | T1 en verde | AC-1 | C | ☐ |
| T3 | Caso de uso `…` con repositorio en memoria | `x/application` | Prueba de contrato | AC-2 | C | ☐ |
| T4 | Repositorio Dexie + esquema | `x/infrastructure` | Prueba con `fake-indexeddb` | — | C | ☐ |
| T5 | Componente / página | `x/ui` o `app/pages` | Testing Library + revisión visual | AC-3 | Q | ☐ |
| T6 | E2E del flujo | `tests/e2e` | Playwright móvil | AC-* | C | ☐ |
| T7 | Actualizar `handoff.md` | docs | — | — | C | ☐ |

**Responsable:** C = Claude Code · Q = Qwen local (ADR-0014; solo hojas, con las pruebas escritas antes por C) · U = dueño del producto (su dispositivo o una decisión).

## Notas

- …
