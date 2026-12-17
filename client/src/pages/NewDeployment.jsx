import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { createDeployment, listServices } from '../api/client.js';
import ErrorMessage from '../components/ErrorMessage.jsx';
import { ENVIRONMENTS, STATUSES } from '../utils/format.js';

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

  const setField = (field) => (event) => setForm({ ...form, [field]: event.target.value });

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
      // e.g. PROMOTION_BLOCKED: shown above the form, the form keeps its values.
      setError(err);
      setSaving(false);
    }
  }

  if (loadError) return <ErrorMessage error={loadError} />;
  if (services === null) return <p aria-busy="true">Loading services…</p>;
  if (services.length === 0) {
    return (
      <p>
        There are no services yet. <Link to="/">Add one on the overview page</Link> first.
      </p>
    );
  }

  return (
    <>
      <hgroup>
        <h2>Record a deployment</h2>
        <p>Production only accepts a version that has already succeeded in staging.</p>
      </hgroup>

      <ErrorMessage error={error} />

      <form onSubmit={handleSubmit}>
        <div className="grid">
          <label>
            Service
            <select value={form.service} onChange={setField('service')} required>
              <option value="">Choose a service…</option>
              {services.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Environment
            <select value={form.environment} onChange={setField('environment')}>
              {ENVIRONMENTS.map((env) => (
                <option key={env} value={env}>
                  {env}
                </option>
              ))}
            </select>
          </label>
          <label>
            Status
            <select value={form.status} onChange={setField('status')}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replace('_', ' ')}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid">
          <label>
            Version
            <input
              value={form.version}
              onChange={setField('version')}
              placeholder="1.4.0"
              pattern="[vV]?\d+\.\d+\.\d+"
              title="Like 1.4.0 or v1.4.0"
              required
            />
          </label>
          <label>
            Commit SHA (optional)
            <input value={form.commitSha} onChange={setField('commitSha')} placeholder="a1b2c3d" />
          </label>
          <label>
            Deployed by
            <input value={form.deployedBy} onChange={setField('deployedBy')} required minLength={2} maxLength={40} />
          </label>
        </div>
        <label>
          Notes (optional)
          <textarea value={form.notes} onChange={setField('notes')} maxLength={300} rows={2} />
        </label>
        <button type="submit" disabled={saving} aria-busy={saving}>
          Record deployment
        </button>
      </form>
    </>
  );
}
