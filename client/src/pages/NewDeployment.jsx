import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { createDeployment, listServices } from '../api/client.js';
import ErrorMessage from '../components/ErrorMessage.jsx';
import Loading from '../components/Loading.jsx';
import Chips from '../components/Chips.jsx';
import { ENVIRONMENTS, STATUSES } from '../utils/format.js';

const ENV_OPTIONS = ENVIRONMENTS.map((env) => ({ value: env, label: env }));
const STATUS_OPTIONS = STATUSES.map((s) => ({ value: s, label: s.replace('_', ' ') }));

export default function NewDeployment() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [services, setServices] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [form, setForm] = useState({
    service: searchParams.get('service') ?? '',
    environment: 'dev',
    version: '',
    commitSha: '',
    deployedBy: '',
    status: 'success',
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    listServices()
      .then((data) => setServices(data.items))
      .catch(setLoadError);
  }, []);

  const set = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const setField = (field) => (event) => set(field, event.target.value);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const body = { ...form };
      if (!body.commitSha.trim()) delete body.commitSha;
      if (!body.notes.trim()) delete body.notes;
      await createDeployment(body);
      navigate(`/services/${form.service}`);
    } catch (err) {
      // e.g. PROMOTION_BLOCKED: shown above the form, which keeps its values.
      setError(err);
      setSaving(false);
    }
  }

  if (loadError) return <ErrorMessage error={loadError} />;
  if (services === null) return <Loading label="Loading services…" />;
  if (services.length === 0) {
    return (
      <div className="card p-10 text-center">
        <p className="font-medium">There are no services yet</p>
        <p className="mt-1 text-zinc-400">Add a service before recording its deployments.</p>
        <Link to="/" className="btn-primary mt-4">Go to overview</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Record a deployment</h1>
        <p className="mt-1 text-zinc-400">Production only accepts a version that has already succeeded in staging.</p>
      </div>

      <form onSubmit={handleSubmit} className="card space-y-5 p-6">
        <ErrorMessage error={error} />

        <div>
          <label className="field-label" htmlFor="dep-service">Service</label>
          <select id="dep-service" className="field" value={form.service} onChange={setField('service')} required>
            <option value="">Choose a service…</option>
            {services.map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <span className="field-label">Environment</span>
            <Chips options={ENV_OPTIONS} value={form.environment} onChange={(v) => set('environment', v)} />
          </div>
          <div>
            <span className="field-label">Status</span>
            <Chips options={STATUS_OPTIONS} value={form.status} onChange={(v) => set('status', v)} />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="field-label" htmlFor="dep-version">Version</label>
            <input
              id="dep-version"
              className="field font-mono"
              value={form.version}
              onChange={setField('version')}
              placeholder="1.4.0"
              pattern="[vV]?\d+\.\d+\.\d+"
              title="Like 1.4.0 or v1.4.0"
              required
            />
          </div>
          <div>
            <label className="field-label" htmlFor="dep-sha">Commit SHA <span className="text-zinc-600">(optional)</span></label>
            <input id="dep-sha" className="field font-mono" value={form.commitSha} onChange={setField('commitSha')} placeholder="a1b2c3d" />
          </div>
          <div>
            <label className="field-label" htmlFor="dep-by">Deployed by</label>
            <input id="dep-by" className="field" value={form.deployedBy} onChange={setField('deployedBy')} placeholder="sarthak" required minLength={2} maxLength={40} />
          </div>
        </div>

        <div>
          <label className="field-label" htmlFor="dep-notes">Notes <span className="text-zinc-600">(optional)</span></label>
          <textarea id="dep-notes" className="field" rows={2} value={form.notes} onChange={setField('notes')} maxLength={300} placeholder="What changed in this release" />
        </div>

        <div className="flex justify-end gap-2 border-t border-zinc-800 pt-5">
          <button type="button" className="btn-secondary" onClick={() => navigate(-1)}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Recording…' : 'Record deployment'}</button>
        </div>
      </form>
    </div>
  );
}
