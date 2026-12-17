import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { createService, getOverview } from '../api/client.js';
import StatusBadge from '../components/StatusBadge.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import Loading from '../components/Loading.jsx';
import Modal from '../components/Modal.jsx';
import { ENVIRONMENTS, timeAgo } from '../utils/format.js';

const EMPTY_FORM = { name: '', team: '', repoUrl: '', description: '' };
const NEXT_ENV = { dev: 'staging', staging: 'production' };

// A version is "waiting to promote" when it is live in one environment
// but the next environment runs something else.
const isAhead = (row, env) => {
  const next = NEXT_ENV[env];
  return Boolean(next && row[env] && row[env].version !== row[next]?.version);
};

function Stat({ label, value, tone = 'text-zinc-100' }) {
  return (
    <div className="card px-4 py-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

// One cell of the matrix: what is live in one environment.
function LiveCell({ live, ahead }) {
  if (!live) return <td className="td text-zinc-600">Not deployed</td>;
  return (
    <td className="td">
      <div className="flex items-center gap-2">
        <span className="font-mono text-[13px] text-zinc-100">{live.version}</span>
        {live.type === 'rollback' && <StatusBadge value="rollback" />}
        {ahead && <span className="size-1.5 rounded-full bg-amber-400" title="Not yet promoted to the next environment" />}
      </div>
      <p className="mt-0.5 text-xs text-zinc-500">
        {live.deployedBy} · {timeAgo(live.createdAt)}
      </p>
    </td>
  );
}

function AddServiceModal({ onClose, onCreated }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const setField = (field) => (event) => setForm({ ...form, [field]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      // Optional fields are sent only when filled in.
      const body = { name: form.name, team: form.team };
      if (form.repoUrl.trim()) body.repoUrl = form.repoUrl;
      if (form.description.trim()) body.description = form.description;
      await createService(body);
      onCreated();
      onClose();
    } catch (err) {
      setError(err);
      setSaving(false);
    }
  }

  return (
    <Modal title="Add a service" description="Services are what you deploy. Each gets dev, staging and production." onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <ErrorMessage error={error} />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="field-label" htmlFor="svc-name">Name</label>
            <input id="svc-name" className="field font-mono" value={form.name} onChange={setField('name')} placeholder="auth-api" required autoFocus />
            <p className="hint">Lowercase, digits and hyphens.</p>
          </div>
          <div>
            <label className="field-label" htmlFor="svc-team">Team</label>
            <input id="svc-team" className="field" value={form.team} onChange={setField('team')} placeholder="platform" required minLength={2} maxLength={40} />
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="svc-repo">Repository URL <span className="text-zinc-600">(optional)</span></label>
          <input id="svc-repo" type="url" className="field" value={form.repoUrl} onChange={setField('repoUrl')} placeholder="https://github.com/acme/auth-api" />
        </div>
        <div>
          <label className="field-label" htmlFor="svc-desc">Description <span className="text-zinc-600">(optional)</span></label>
          <input id="svc-desc" className="field" value={form.description} onChange={setField('description')} maxLength={200} placeholder="Login, sessions and tokens" />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Adding…' : 'Add service'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function Overview() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await getOverview();
      setItems(data.items);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Summary numbers, worked out from the overview data already loaded.
  const stats = useMemo(() => {
    if (!items) return null;
    const cells = items.flatMap((row) => ENVIRONMENTS.map((env) => row[env]));
    return {
      services: items.length,
      inProduction: items.filter((row) => row.production).length,
      onRollback: cells.filter((cell) => cell?.type === 'rollback').length,
      waiting: items.filter((row) => isAhead(row, 'dev') || isAhead(row, 'staging')).length,
    };
  }, [items]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">What's live</h1>
          <p className="mt-1 text-zinc-400">The latest successful deployment of every service in each environment.</p>
        </div>
        <button type="button" className="btn-secondary" onClick={() => setAdding(true)}>
          <span aria-hidden="true">+</span> Add service
        </button>
      </div>

      <ErrorMessage error={error} />

      {stats && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Services" value={stats.services} />
          <Stat label="Live in production" value={stats.inProduction} />
          <Stat label="Running a rollback" value={stats.onRollback} tone="text-violet-300" />
          <Stat label="Waiting to promote" value={stats.waiting} tone="text-amber-300" />
        </div>
      )}

      {items === null && !error && <Loading label="Loading overview…" />}

      {items?.length === 0 && (
        <div className="card p-10 text-center">
          <p className="font-medium">Start by adding your first service</p>
          <p className="mt-1 text-zinc-400">Then record its deployments to see what's live where.</p>
          <button type="button" className="btn-primary mt-4" onClick={() => setAdding(true)}>Add service</button>
        </div>
      )}

      {items?.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-zinc-800">
              <tr>
                <th className="th">Service</th>
                {ENVIRONMENTS.map((env) => (
                  <th key={env} className="th capitalize">{env}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {items.map((row) => (
                <tr key={row.service._id} className="transition-colors hover:bg-zinc-800/30">
                  <td className="td">
                    <Link to={`/services/${row.service._id}`} className="font-medium text-zinc-100 hover:underline">
                      {row.service.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-zinc-500">{row.service.team}</p>
                  </td>
                  {ENVIRONMENTS.map((env) => (
                    <LiveCell key={env} live={row[env]} ahead={isAhead(row, env)} />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {items?.length > 0 && (
        <p className="flex items-center gap-2 text-xs text-zinc-500">
          <span className="size-1.5 rounded-full bg-amber-400" /> live here but not yet in the next environment
        </p>
      )}

      {adding && <AddServiceModal onClose={() => setAdding(false)} onCreated={load} />}
    </div>
  );
}
