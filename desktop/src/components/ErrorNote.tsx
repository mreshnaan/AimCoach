export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mb-4 rounded-lg border border-red/50 bg-red/10 px-3.5 py-2.5 text-sm">
      {message}
    </p>
  );
}
