import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { createService, getOverview } from '../api/client.js';
import StatusBadge from '../components/StatusBadge.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import { ENVIRONMENTS, timeAgo } from '../utils/format.js';

const EMPTY_FORM = { name: '', team: '', repoUrl: '', description: '' };

// One cell of the matrix: what is live in one environment, or a dash.
function LiveCell({ live }) {
  if (!live) return <td>—</td>;
  return (
    <td>
      <strong>{live.version}</strong> {live.type === 'rollback' ? <StatusBadge value="rollback" /> : null}
      <br />
      <small>
        {live.deployedBy} · {timeAgo(live.createdAt)}
      </small>
    </td>
  );
}

function AddServiceForm({ onCreated }) {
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
      setForm(EMPTY_FORM);
      onCreated();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <details>
      <summary>Add a service</summary>
      <ErrorMessage error={error} />
      <form onSubmit={handleSubmit}>
        <div className="grid">
          <label>
            Name
            <input value={form.name} onChange={setField('name')} placeholder="auth-api" required />
            <small>Lowercase letters, digits and hyphens.</small>
          </label>
          <label>
            Team
            <input value={form.team} onChange={setField('team')} placeholder="platform" required minLength={2} maxLength={40} />
          </label>
        </div>
        <div className="grid">
          <label>
            Repository URL (optional)
            <input type="url" value={form.repoUrl} onChange={setField('repoUrl')} placeholder="https://github.com/acme/auth-api" />
          </label>
          <label>
            Description (optional)
            <input value={form.description} onChange={setField('description')} maxLength={200} />
          </label>
        </div>
        <button type="submit" disabled={saving} aria-busy={saving}>
          Add service
        </button>
      </form>
    </details>
  );
}

export default function Overview() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);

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

  return (
    <>
      <hgroup>
        <h2>What's live</h2>
        <p>The latest successful deployment of every service in each environment.</p>
      </hgroup>

      <AddServiceForm onCreated={load} />
      <ErrorMessage error={error} />

      {items === null && !error ? <p aria-busy="true">Loading overview…</p> : null}
      {items?.length === 0 ? <p>No services yet. Add one above to get started.</p> : null}

      {items?.length > 0 ? (
        <div className="overflow-auto">
          <table>
            <thead>
              <tr>
                <th scope="col">Service</th>
                {ENVIRONMENTS.map((env) => (
                  <th key={env} scope="col">
                    {env}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.service._id}>
                  <td>
                    <Link to={`/services/${row.service._id}`}>{row.service.name}</Link>
                    <br />
                    <small>{row.service.team}</small>
                  </td>
                  {ENVIRONMENTS.map((env) => (
                    <LiveCell key={env} live={row[env]} />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  );
}
