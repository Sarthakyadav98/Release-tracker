const STYLES = {
  success: { background: '#1f7a3a', label: 'success' },
  failed: { background: '#b3261e', label: 'failed' },
  in_progress: { background: '#9a6700', label: 'in progress' },
  rollback: { background: '#5a3ea8', label: 'rollback' },
};

// Small coloured pill for a deployment status, or for the "rollback" type.
export default function StatusBadge({ value }) {
  const style = STYLES[value];
  if (!style) return null;
  return (
    <span
      style={{
        background: style.background,
        color: '#fff',
        borderRadius: '999px',
        padding: '0.1rem 0.55rem',
        fontSize: '0.75rem',
        whiteSpace: 'nowrap',
      }}
    >
      {style.label}
    </span>
  );
}
