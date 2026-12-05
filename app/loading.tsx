// Shown between screens while the next one loads. Calm, no spinner racing.
export default function Loading() {
  return (
    <main className="main" aria-busy="true">
      <div className="loading" role="status">
        <span className="breathe" aria-hidden />
        <span className="muted">One moment…</span>
      </div>
    </main>
  );
}
