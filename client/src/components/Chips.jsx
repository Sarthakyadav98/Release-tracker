// A row of toggle chips (a segmented control). options: [{ value, label }]
export default function Chips({ options, value, onChange, disabled }) {
  return (
    <div className="inline-flex flex-wrap gap-1">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
              active ? 'bg-zinc-100 text-zinc-900' : 'bg-zinc-800/80 text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
