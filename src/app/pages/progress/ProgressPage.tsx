import pages from '../pages.module.css';

// "Progreso" (spec 012 plan §6.4). Loaded apart with React.lazy (plan §6.3), hence the default
// export. For now, the empty page of spec 000 §6; checkpoint D builds the screen.
export default function ProgressPage() {
  return (
    <>
      <title>Progreso · Gym</title>
      <h1>Progreso</h1>
      <p className={pages.empty}>Aún no hay entrenamientos registrados.</p>
    </>
  );
}
