// Shown for screens not built yet.
export function Placeholder({ title }: { title: string }) {
  return (
    <section className="rounded-xl border bg-card p-6">
      <h2 className="text-3xl">{title}</h2>
      <p className="mt-2 text-muted-foreground">Coming in the next step.</p>
    </section>
  );
}
