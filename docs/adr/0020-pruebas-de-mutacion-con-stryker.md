# ADR-0020: Pruebas de mutación del dominio con Stryker

- **Estado:** Aceptado (14-dic-2026, al cerrar la spec 010)
- **Fecha:** 13-dic-2026
- **Relacionado:** P-5, P-7, RNF-08, ADR-0015, ADR-0016, retrospectiva del MVP (H-17, C-5, S-4), plan de la spec 010 §6.6

## Contexto

Desde la fase 1, cada prueba en verde se valida con mutantes escritos a mano (C-5): se cambia el código, se corre la prueba y se comprueba que falla. El método funciona, pero su ejecución manual falló varias veces (H-17):

- mutantes que no compilaban y "morían" porque fallaba el build, no la prueba (spec 005b);
- reemplazos globales con `sed …/g` que tocaron otra regex (spec 008 T5);
- un script de zsh que pasaba `$T` como una sola ruta, así que Vitest no encontraba pruebas y todos los mutantes "sobrevivían" (spec 005b T4);
- un `cp` de respaldo que restauró una copia vieja del archivo (T16);
- mutantes con un `throw` incondicional o equivalentes, contados como muertos.

La spec 010 construye el dominio de `progression`: muchas reglas con límites numéricos (rejilla, escalera, porcentajes, precedencia), justo donde un mutante escrito a mano es más fácil de equivocar. La retrospectiva dejó S-4 para decidirlo al planear la 010.

`@stryker-mutator/vitest-runner` 10.1.1 declara `vitest >= 2.0.0` como dependencia par; el proyecto usa Vitest 5.1.0.

## Opciones

1. **Seguir con mutantes a mano y hacer el script más robusto:** sin dependencias nuevas. Pero los fallos de H-17 son de ejecución (compilar, restaurar, pasar rutas), y cada spec vuelve a escribir sus mutantes y su script.
2. **Stryker con el runner de Vitest, acotado al dominio:** genera los mutantes, trabaja sobre una copia del proyecto (nunca toca el árbol real), marca aparte los que no compilan y da un informe por mutante. Son dos dependencias de desarrollo con sus transitivas (más superficie de cadena de suministro, revisada por Trivy, ADR-0016) y más tiempo de ejecución.
3. **Stryker en todo el código y en el CI:** la cobertura más amplia, pero lento, con muchos mutantes equivalentes en la UI y un check más que puede ponerse rojo sin un fallo real.

## Decisión

Se elige la opción 2, con estas reglas:

- **Dependencias:** `@stryker-mutator/core` y `@stryker-mutator/vitest-runner`, en `devDependencies`, con versión exacta como el resto. No entran en el bundle. Deben instalar con `npm ci --strict-allow-scripts` y pasar Trivy.
- **Alcance:** `mutate` solo incluye `src/modules/progression/domain/**`. `health/domain` se añade cuando una spec lo toque. La UI y `application` siguen con mutantes a mano cuando la tarea lo pida (C-5).
- **Cuándo:** `npm run mutate` en la tarea que pone el dominio en verde, en local. No corre en el CI.
- **Umbral:** la primera vez no hay umbral de corte (`break: null`). Cada mutante que sobrevive se revisa: o se añade la prueba que falta, o se anota en `tasks.md` como equivalente, con el motivo. Con esa experiencia se fija un umbral en un ADR que reemplace a este.
- **Prueba inicial:** la primera tarea de la 010 instala Stryker y lo corre sobre el dominio en rojo. Si no funciona con Vitest 5, o si los mutantes equivalentes o el tiempo lo hacen inútil, este ADR pasa a `Obsoleto` y se sigue con la opción 1.

## Resultado en la spec 010

Detalle en las notas de [`specs/010-progresion/tasks.md`](../specs/010-progresion/tasks.md) (T1, T3, T5 y T7).

- **Instalación (T1):** Stryker 10.1.1 corre con Vitest 5.1.0 e instala con `npm ci --strict-allow-scripts`. Trivy encontró dos avisos en sus transitivas: `qs` se corrigió con un `overrides` y `minimatch` ya estaba aceptado en `.trivyignore`.
- **Prueba inicial (T3):** sobre `steps.ts`, 57 mutantes, 0 sobrevivientes, unos 4 s, sin ajustes.
- **Uso (T5 y T7):** sobre todo el dominio, la primera corrida dejó 7 sobrevivientes de 523. Tres eran pruebas que faltaban y cuatro, código escrito de forma que el mutante no cambiaba el resultado; se reescribió. Corrida final: 514 mutantes, 0 sobrevivientes, ninguno anotado como equivalente, en unos 5 s.
- Ninguno de los fallos de H-17 se repitió en el dominio. `application`, los hooks, la UI y los E2E siguieron con mutantes a mano (C-5).

## Consecuencias

- (+) Los mutantes del dominio salen de una herramienta, no de un script nuevo por spec; desaparecen los fallos de compilación, restauración y rutas de H-17.
- (+) El informe deja registro de qué sobrevivió y por qué.
- (−) Dos dependencias de desarrollo más y sus transitivas: más avisos posibles de Trivy (ADR-0016) y más actualizaciones de Dependabot.
- (−) Más tiempo por corrida que unos pocos mutantes a mano; por eso solo el dominio y solo en local.
- Pasa a `Aceptado` al cerrar la spec 010 si la prueba inicial y el uso en sus tareas salen bien. Revisar al sumar `health/domain` o si los mutantes equivalentes se vuelven ruido.
