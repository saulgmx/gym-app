# Changelog

Cambios notables de la app, por versión. Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/); versiones según [SemVer](https://semver.org/lang/es/). Mientras la versión empiece con `0`, la app y su formato de datos pueden cambiar sin aviso.

Cada feature cita su spec en `docs/specs/NNN-<feature>/`.

## [Sin publicar]

## [0.7.0] - 2026-12-21

El plan nuevo llega con las instalaciones nuevas; una app ya instalada conserva el suyo.

### Añadido

- **Curl femoral sentado** y **Press de pecho en máquina** en el catálogo (spec 010c). El curl anterior pasa a llamarse "Curl femoral acostado" y conserva su historial.
- **Más alternativas para entrenar en otros gimnasios** (spec 010c): prensa y hack squat, presses en máquina, fondos, remo en polea, pantorrilla y tríceps.

### Cambiado

- **Plan de entrenamiento revisado** (spec 010c): sesiones de 70 min como máximo, un solo ejercicio pesado de pierna a dos piernas por sesión, volumen más equilibrado y notas de seguridad en prensa, hack squat, curl femoral y pantorrilla.

## [0.6.0] - 2026-12-21

Cierra los cambios de la app de la spec 010b.

### Añadido

- **Remo en máquina con apoyo de pecho** (spec 010b): alternativa al remo con mancuernas en Full body B, Torso A, Pull y Upper, con su propio historial y su propia sugerencia. Llega con las instalaciones nuevas; una app ya instalada conserva su catálogo hasta restaurar un respaldo corregido.

### Cambiado

- **Un cambio a la vez** (spec 010b): si hoy tocan más series que las que hiciste la última vez, la app mantiene el peso y lo explica en la sesión; el peso sube cuando las series ya no aumentan. "Hoy subes" sigue la misma regla.
- **Pasos de mancuerna** (spec 010b): las mancuernas suben y bajan de 1 en 1 kg hasta 10 kg, y de 2 en 2 a partir de ahí.
- **Mensaje de subida** (spec 010b): "La última vez hiciste N × M" cuenta también las series extra que llegaron al tope.

### Corregido

- **Remo con apoyo de pecho** (spec 010b): estaba registrado como máquina y sugería saltos de 5 kg; ahora es con mancuernas. En una app ya instalada se corrige con el mismo respaldo.

## [0.5.0] - 2026-12-14

Cierra la spec 012.

### Añadido

- **Progreso** (spec 012): la pestaña "Progreso" muestra, por ejercicio, la mejor serie de cada semana en una gráfica de línea con las semanas ligeras o de descarga marcadas, la última semana, la mejor marca, el avance desde la primera semana normal y la lista por semana; también funciona con asistencia y lastre. La pestaña "Dolor lumbar" grafica el dolor de las últimas 12 sesiones con la banda de alerta y lista cada sesión con enlace a su detalle. Se elige el ejercicio en una hoja, la pestaña queda en la URL y todo funciona sin conexión. La gráfica (uPlot) se carga aparte, solo al abrir "Progreso"; la base y el respaldo no cambian.

## [0.4.0] - 2026-12-14

Cierra la spec 011.

### Añadido

- **Semana de descarga** (spec 011): "Hoy" recomienda una semana de descarga cuando los ejercicios principales llevan 3 semanas sin progresar o cuando el dolor lumbar pasó el umbral en las 2 últimas sesiones. También se puede empezar una cuando quieras desde el botón "Hacer una semana de descarga", y terminarla antes. Durante los 7 días, la tarjeta de "Hoy" y la sesión llevan la mitad de las series, el mismo peso y RIR 4, y las sugerencias de carga son de descarga, también en la semana 15 del plan. Funciona sin conexión. La base pasa a la versión 4 sin perder datos, y el respaldo incluye la descarga; los respaldos anteriores se siguen restaurando.

## [0.3.1] - 2026-12-14

Corrección sin funciones nuevas.

### Corregido

- **Tabla de series en pantallas angostas** (spec 004 AC-35): por debajo de 360 px de ancho, los campos de kilos, repeticiones y RIR medían 37 px de ancho; ahora miden al menos 44 × 44 px, como el resto de los controles. Las columnas "Serie" y "Anterior" se hacen más angostas para dejarles lugar.

## [0.3.0] - 2026-12-14

Cierra la spec 010.

### Añadido

- **Progresión de carga** (spec 010): al empezar la sesión, el peso de cada ejercicio ya viene puesto según la última vez (subir, mantener o bajar), y la tarjeta del ejercicio dice qué hacer y por qué. Respeta el rango, el RIR, el equipo, la asistencia y el lastre, y no sugiere subir con dolor alto o señales de alarma. "Hoy" muestra en "Hoy subes" los ejercicios que suben en la sesión del día. Funciona sin conexión; la base y el respaldo no cambian.

## [0.2.0] - 2026-12-13

Cierra la spec 009.

### Añadido

- **Temporizador de descanso** (spec 009): al marcar una serie aparece una tarjeta en el pie de la sesión con el descanso del ejercicio, su rango y los controles "−15 s", "+15 s" y "Saltar". Avisa con un tono y un anuncio al llegar al mínimo y al terminar, sobrevive a una recarga, funciona sin conexión y mantiene la pantalla encendida mientras corre.

## [0.1.0] - 2026-11-23

Primer release: el MVP. Agrupa las specs 000 a 008.

### Añadido

- **Esqueleto instalable** (spec 000): PWA con app shell offline, monolito modular con fronteras verificadas por dependency-cruiser, presupuesto de bundle y headers de seguridad.
- **Plan cargado y "Hoy"** (spec 001): seed del plan de 3 bloques en IndexedDB; "Hoy" muestra la sesión que toca, con factores de bloque y deload aplicados.
- **Sesión activa** (spec 002): registro de series con la columna "anterior", guardado inmediato en Dexie y recuperación de la sesión en curso.
- **Rediseño de "Hoy"** (spec 003) y **de la sesión activa** (spec 004).
- **Cierre de sesión** (spec 005): resumen, registro de dolor lumbar y alertas orientativas.
- **Una sola sesión cerrada por día** (spec 005b).
- **Historial de sesiones** (spec 006).
- **Respaldo** (spec 007): exportar e importar todos los datos en JSON, validado con Zod.
- **Exportar las series a CSV** (spec 008).

[Sin publicar]: https://github.com/saulgmx/gym-app/compare/v0.7.0...HEAD
[0.7.0]: https://github.com/saulgmx/gym-app/releases/tag/v0.7.0
[0.6.0]: https://github.com/saulgmx/gym-app/releases/tag/v0.6.0
[0.5.0]: https://github.com/saulgmx/gym-app/releases/tag/v0.5.0
[0.4.0]: https://github.com/saulgmx/gym-app/releases/tag/v0.4.0
[0.3.1]: https://github.com/saulgmx/gym-app/releases/tag/v0.3.1
[0.3.0]: https://github.com/saulgmx/gym-app/releases/tag/v0.3.0
[0.2.0]: https://github.com/saulgmx/gym-app/releases/tag/v0.2.0
[0.1.0]: https://github.com/saulgmx/gym-app/releases/tag/v0.1.0
