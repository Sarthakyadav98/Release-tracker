const STYLES = {
  success: 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/20',
  failed: 'bg-rose-500/10 text-rose-400 ring-rose-500/20',
  in_progress: 'bg-amber-500/10 text-amber-400 ring-amber-500/20',
  rollback: 'bg-violet-500/10 text-violet-300 ring-violet-500/25',
};

const LABELS = { in_progress: 'in progress' };

// Pill for a deployment status, or for the "rollback" type.
export default function StatusBadge({ value }) {
  const style = STYLES[value];
  if (!style) return null;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap ${style}`}
    >
      {value === 'in_progress' && <span className="size-1.5 animate-pulse rounded-full bg-amber-400" />}
      {LABELS[value] ?? value}
    </span>
  );
}
