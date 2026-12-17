export default function Loading({ label = 'Loading…' }) {
  return (
    <div className="flex items-center gap-2 py-10 text-zinc-500">
      <span className="size-4 animate-spin rounded-full border-2 border-zinc-700 border-t-zinc-300" />
      {label}
    </div>
  );
}
