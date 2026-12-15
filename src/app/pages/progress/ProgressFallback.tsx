// While the "Progreso" chunk downloads (spec 012 plan §6.3 and §6.4, spec §6.1 "Cargando"): only
// the heading, as "Historial" while it reads. In the initial bundle, so it imports nothing heavy.
export function ProgressFallback() {
  return (
    <>
      <title>Progreso · Gym</title>
      <h1>Progreso</h1>
    </>
  );
}
