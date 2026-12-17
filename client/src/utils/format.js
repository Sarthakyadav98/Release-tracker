export const ENVIRONMENTS = ['dev', 'staging', 'production'];
export const STATUSES = ['in_progress', 'success', 'failed'];

const UNITS = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];
const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

// "3 hours ago", "yesterday", ...
export function timeAgo(date) {
  const seconds = Math.round((new Date(date) - Date.now()) / 1000);
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return 'just now';
}

export const formatDate = (date) => new Date(date).toLocaleString();
