// Shows an ApiError: its message, plus field-level details from validation errors.
export default function ErrorMessage({ error }) {
  if (!error) return null;
  return (
    <article role="alert" style={{ borderLeft: '4px solid #b3261e', padding: '0.75rem 1rem' }}>
      <strong>{error.message}</strong>
      {error.details?.length > 0 && (
        <ul style={{ margin: '0.5rem 0 0' }}>
          {error.details.map((d, i) => (
            <li key={i}>
              {d.field ? <code>{d.field}</code> : null} {d.message}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
