// Red banner for an ApiError: its message, plus field-level details from validation errors.
export default function ErrorMessage({ error, className = '' }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className={`rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300 ${className}`}
    >
      <p className="font-medium">{error.message}</p>
      {error.details?.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 text-rose-300/90">
          {error.details.map((d, i) => (
            <li key={i}>
              {d.field ? <code className="font-mono text-xs text-rose-200">{d.field}</code> : null} {d.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
