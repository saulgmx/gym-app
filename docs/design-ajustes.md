# Diseño de "Ajustes", el recordatorio de respaldo y borrar datos (para evaluar contra la spec 014)

Estado: **diseño elegido** (22-dic-2026), pendiente de implementar; lo construye la spec 014 ([`specs/014-ajustes/spec.md`](specs/014-ajustes/spec.md)). Fuente visual: lienzo "App de seguimiento de entrenamiento: diseño" (https://claude.ai/artifact/4n7JmYVCDFjgH558Foi2Zk), tableros **"Ajustes B: resumen y hojas"** (`AjustesB.dc.html`), **"Hoy: recordatorio de respaldo"** (`HoyRespaldo.dc.html`, ajuste `estado`) y **"Ajustes: borrar datos"** (`AjustesBorrar.dc.html`, ajuste `estado`). "Ajustes A" (todo a la vista) está descartado. Las cifras y fechas de los tableros son de ejemplo.

Rutas: `/ajustes` (existe desde la spec 007) y `/` para el aviso. **Sin pantallas nuevas:** cambia Ajustes y se añade un aviso a "Hoy".

Requerimientos: RF-50 (solo incrementos), RF-51, RF-42 y RF-43.

Documentos hermanos: [`design-hoy.md`](design-hoy.md), [`modules/progression.md`](modules/progression.md), [`modules/health.md`](modules/health.md), [`modules/data.md`](modules/data.md).

Restricción de producto: ningún ajuste puede dejar la app menos cautelosa con el dolor que hoy (P-1).

## 1. Estructura de Ajustes (de arriba a abajo)

1. **Título** "Ajustes".
2. **Respaldo:** lo que ya existe (specs 007 y 008), con una línea nueva sobre los botones: "Último respaldo: 20 nov 2026 (hace 32 días)".
3. **Entrenamiento** (nueva): una tarjeta con dos filas de 64 px o más. Cada fila lleva nombre, valor actual y un chevron, y abre su hoja.
   - "Incrementos de peso": "Barra 2.5 · Mancuernas 2 · Máquina 5" y, en otra línea, "Polea 2.5 · Lastre 2.5 · Asistencia 5 kg".
   - "Umbral de dolor lumbar": "Más de 3 de 10".
4. **Borrar datos** (nueva): "Borra tus sesiones, tu registro de dolor y tus ajustes de este teléfono. La app queda como recién instalada." y el botón "Borrar todos los datos", con borde y texto en `--warn`.
5. **Aviso:** el texto médico de P-1, sin cambios.

## 2. Hoja "Incrementos de peso" (RF-50)

Hoja inferior con "Listo" para cerrar. Texto: "Cuánto sube o baja la app cada vez que sugiere un peso. Pon el paso que tiene tu gimnasio. Las mancuernas de menos de 10 kg van de 1 en 1."

| Fila | Nota | Por defecto |
|---|---|---|
| Barra | | 2.5 kg |
| Mancuernas | "Desde 10 kg" | 2 kg |
| Máquina | | 5 kg |
| Polea | | 2.5 kg |
| Lastre | "Dominadas y fondos" | 2.5 kg |
| Asistencia | "Dominadas y fondos" | 5 kg |

- Cada fila tiene un botón − y otro +, de 44 px, que recorren la lista **1, 1.25, 2, 2.5, 5 y 10 kg**. En los extremos, el botón se deshabilita. No se escriben números.
- El cambio se guarda al tocar, sin botón "Guardar" (P-2). "Listo" solo cierra.
- Las mancuernas de menos de 10 kg siguen de 1 en 1, fijo (RN-PRG-18): el ajuste solo cambia el paso desde 10 kg. Así se concilia RF-50 con la spec 010b.

## 3. Hoja "Umbral de dolor lumbar" (RF-51)

- Texto: "Con más de 3 de 10, la app baja la carga de los ejercicios de esa sesión. Si pasa en 2 sesiones seguidas, te avisa en Hoy y recomienda una descarga." El número es el valor elegido.
- Tres opciones, **1, 2 y 3**, con la elegida en `--accent`. Por defecto, 3. Se guarda al tocar.
- Debajo: "El máximo es 3. Un número menor es más cauteloso." y "Los mensajes que ves al cerrar la sesión no cambian con este número." (la segunda frase no está en el tablero; spec 014 §6).
- El usuario puede hacer la app más estricta, nunca más permisiva: un umbral mayor retrasaría la bajada de carga y la descarga (P-1).
- Las bandas 0-3, 4-6 y 7-10 y sus mensajes no se mueven (RN-HLT-02).

## 4. Recordatorio de respaldo en "Hoy" (RF-42)

- `Note` en tono neutro, entre la fila superior y la tarjeta de la sesión. Si también hay aviso de dolor, el de dolor va primero.
- Aparece cuando pasan más de 30 días desde el último respaldo o, si nunca hubo uno, desde la primera sesión cerrada.
- Enlace "Ir a Ajustes" (44 px). No se puede cerrar: desaparece al hacer un respaldo.

| Caso | Texto |
|---|---|
| Hubo un respaldo | "Tu último respaldo es del 20 de noviembre. Descarga uno nuevo para no perder tus datos." |
| Nunca hubo uno | "Llevas más de 30 días entrenando y no has hecho un respaldo en este teléfono." (el tablero lleva un texto anterior; spec 014 §6) |

Exportar el CSV no cuenta como respaldo: no se puede restaurar. No hay notificaciones del sistema (v1.1).

## 5. Borrar datos (RF-43)

Diálogo inferior, con las piezas de la vista previa de "Restaurar respaldo":

1. "¿Borrar todos los datos?"
2. "Se borran 18 sesiones con 312 series, tu registro de dolor y tus ajustes. El plan empieza de nuevo esta semana." Sin sesiones: "No tienes sesiones guardadas. Se borran tus ajustes. El plan empieza de nuevo esta semana."
3. "Último respaldo: 20 nov 2026 (hace 32 días). Lo que hiciste después no está en él.", o "No has hecho un respaldo en este teléfono."
4. Botón "Descargar respaldo antes". No cierra el diálogo.
5. "No se puede deshacer.", en `--warn`.
6. "Cancelar" y "Borrar todo" (fondo `--warn`). No hay que escribir una palabra.

| Estado | Qué se ve |
|---|---|
| Borrando | Los botones se deshabilitan; "Borrando…" |
| Borrado | El diálogo se cierra y, bajo el botón, "Datos borrados. El plan empieza de nuevo esta semana." |
| Sesión en curso | El diálogo no se abre: "Tienes una sesión en curso. Termínala o descártala antes de borrar los datos." (mismo criterio que RN-DAT-05) |

"Esta semana" es la semana en que se borra, como en una instalación nueva (RN-PLN-13).

## 6. Accesibilidad

- Controles de 44 px o más; contraste AA; funciona a 320 px.
- Las hojas y el diálogo usan `shared/ui/Dialog`: `role="dialog"`, `aria-modal`, foco atrapado y Escape. Al cerrar, el foco vuelve a la fila o al botón que lo abrió. En el diálogo de borrar, el foco empieza en "Cancelar" (P-2).
- Los botones − y + llevan el equipo en su nombre ("Subir el paso de Barra") y el valor nuevo se anuncia. El tablero solo dice "Subir el paso": manda este documento.
- El umbral es un grupo de opciones (`radiogroup` o `input type="radio"`), con el número dicho en texto y no solo por color.

## 7. Fuera de alcance

- **Libras:** el gimnasio del usuario usa kg (22-dic-2026). Si algún día hacen falta, la unidad iría **por ejercicio**, no como interruptor global: un gimnasio puede mezclar equipos en lb y en kg, y RN-TRN-04 solo admite múltiplos de 0.25 kg.
- Incrementos por ejercicio: solo por tipo de equipo.
- Color de acento (RF-52, P2), notificaciones y peso corporal (spec 013, aplazada).

## 8. Decisiones (cerradas el 22-dic-2026)

1. **Seis incrementos** elegidos de una lista corta; se añade la polea, que RF-50 no menciona.
2. **Solo kilogramos.**
3. **Umbral de 1 a 3**, con 3 por defecto.
4. **Recordatorio a los 30 días**, en "Hoy" y sin notificaciones.
5. **Borrar** con un botón de confirmación, ofreciendo antes un respaldo y bloqueado con una sesión en curso.
6. **Ajustes B:** los incrementos y el umbral se cambian pocas veces; en hojas, la página queda corta y borrar datos y el aviso médico no se van al fondo.

## 9. Preguntas resueltas (22-dic-2026)

1. **Umbral 1 o 2 y mensajes de banda:** los mensajes del Cierre no cambian, porque ya están validados; la hoja del umbral lo explica.
2. **Texto del umbral:** se enseña al traumatólogo antes de publicar la versión.
3. **Qué cuenta como respaldo:** compartir o descargar; no cuentan cancelar la hoja de compartir ni restaurar un archivo.
4. **Fecha del último respaldo:** no viaja en el respaldo y se borra con "Borrar todo".
5. **Con una sesión en curso** no se muestra el recordatorio.

## 10. Cambios que pide en otros documentos

- **`spec.md` §6.2** dice que el umbral "solo decide el aviso persistente". Contradice §6.1 (bajar 10%) y §6.3 (deload), que también lo usan. Se corrige §6.2 y RF-51 gana el rango 1 a 3.
- **`spec.md` RF-50 y §7.2:** los seis incrementos, mancuernas desde 10 kg y las libras fuera de v1.0.
- **Contratos:** `progression` (incrementos en `progressionSettings`), `health` (`healthSettings`) y `data` (`dataMeta`, borrar todo; RN-DAT-06 y RN-DAT-07 salieron del contrato "hasta su spec", que es esta). Los detalles, en el plan de la 014.
