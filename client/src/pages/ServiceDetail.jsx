import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  getService,
  listDeployments,
  rollback,
  updateDeploymentStatus,
} from '../api/client.js';
import StatusBadge from '../components/StatusBadge.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import { ENVIRONMENTS, STATUSES, formatDate, timeAgo } from '../utils/format.js';

const PAGE_SIZE = 10;

// Buttons live inside table cells and next to each other, so they must not take
// the full width Pico gives them by default.
const INLINE_BUTTON = { width: 'auto', padding: '0.25rem 0.6rem', marginBottom: 0 };

export default function ServiceDetail() {
  const { id } = useParams();

  const [service, setService] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Valid rollback targets per environment, and the form state behind each one.
  const [options, setOptions] = useState({});
  const [forms, setForms] = useState({});

  const [environment, setEnvironment] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [history, setHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState(null);

  // The one action in flight, e.g. "rollback:staging" — every button is disabled
  // while it is set, so nothing can be submitted twice.
  const [busy, setBusy] = useState(null);
  const [statusError, setStatusError] = useState(null);
  const [rollbackError, setRollbackError] = useState(null);

  // Versions that already succeeded in an environment, minus the one live there:
  // offering only those keeps the select from producing a 422.
  const loadOptions = useCallback(
    async (current) => {
      const live = ENVIRONMENTS.filter((env) => current?.[env]);
      const lists = await Promise.all(
        live.map((env) =>
          listDeployments({ service: id, environment: env, status: 'success', limit: 100 })
        )
      );

      const next = {};
      live.forEach((env, i) => {
        const versions = [...new Set(lists[i].items.map((d) => d.version))];
        next[env] = versions.filter((version) => version !== current[env].version);
      });
      setOptions(next);
    },
    [id]
  );

  const loadService = useCallback(async () => {
    setError(null);
    try {
      const data = await getService(id);
      setService(data);
      await loadOptions(data.current);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id, loadOptions]);

  const loadHistory = useCallback(
    async (signal) => {
      setHistoryError(null);
      setHistoryLoading(true);
      try {
        const data = await listDeployments({
          service: id,
          environment,
          status,
          page,
          limit: PAGE_SIZE,
        });
        if (!signal?.cancelled) setHistory(data);
      } catch (err) {
        if (!signal?.cancelled) setHistoryError(err);
      } finally {
        if (!signal?.cancelled) setHistoryLoading(false);
      }
    },
    [id, environment, status, page]
  );

  useEffect(() => {
    setLoading(true);
    loadService();
  }, [loadService]);

  // A slow response for a filter the user has already changed must not land.
  useEffect(() => {
    const signal = { cancelled: false };
    loadHistory(signal);
    return () => {
      signal.cancelled = true;
    };
  }, [loadHistory]);

  // What is live, the history and the rollback choices all move together.
  const refresh = useCallback(
    () => Promise.all([loadService(), loadHistory()]),
    [loadService, loadHistory]
  );

  async function markStatus(deploymentId, next) {
    setBusy(`status:${deploymentId}:${next}`);
    setStatusError(null);
    try {
      await updateDeploymentStatus(deploymentId, next);
      await refresh();
    } catch (err) {
      setStatusError(err);
    } finally {
      setBusy(null);
    }
  }

  async function submitRollback(event, env) {
    event.preventDefault();
    const form = forms[env] ?? {};
    setBusy(`rollback:${env}`);
    setRollbackError(null);
    try {
      await rollback({
        service: id,
        environment: env,
        targetVersion: form.targetVersion,
        deployedBy: form.deployedBy,
        ...(form.notes ? { notes: form.notes } : {}),
      });
      setForms((current) => ({ ...current, [env]: {} }));
      await refresh();
    } catch (err) {
      setRollbackError(err);
    } finally {
      setBusy(null);
    }
  }

  const setField = (env, field, value) =>
    setForms((current) => ({ ...current, [env]: { ...current[env], [field]: value } }));

  // A filter change can only mean page 1: the old page may not exist any more.
  const changeEnvironment = (value) => {
    setEnvironment(value);
    setPage(1);
  };

  const changeStatus = (value) => {
    setStatus(value);
    setPage(1);
  };

  const anyBusy = busy !== null;

  if (loading) return <p aria-busy="true">Loading service…</p>;
  if (!service) return <ErrorMessage error={error} />;

  const liveEnvironments = ENVIRONMENTS.filter((env) => service.current?.[env]);

  function renderHistory() {
    if (!history) return historyLoading ? <p aria-busy="true">Loading history…</p> : null;
    if (history.items.length === 0) return <p>No deployments match these filters.</p>;

    return (
      <div className="overflow-auto" aria-busy={historyLoading}>
        <table>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Environment</th>
              <th scope="col">Version</th>
              <th scope="col">Status</th>
              <th scope="col">Type</th>
              <th scope="col">Deployed by</th>
              <th scope="col">Notes</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {history.items.map((deployment) => (
              <tr key={deployment._id}>
                <td>
                  {formatDate(deployment.createdAt)}
                  <br />
                  <small>{timeAgo(deployment.createdAt)}</small>
                </td>
                <td>{deployment.environment}</td>
                <td>
                  {deployment.version}
                  {deployment.rollbackFrom ? (
                    <>
                      <br />
                      <small>rolled back from {deployment.rollbackFrom}</small>
                    </>
                  ) : null}
                </td>
                <td>
                  <StatusBadge value={deployment.status} />
                </td>
                <td>{deployment.type}</td>
                <td>{deployment.deployedBy}</td>
                <td>{deployment.notes || <small>—</small>}</td>
                <td>
                  {deployment.status === 'in_progress' ? (
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <button
                        type="button"
                        style={INLINE_BUTTON}
                        disabled={anyBusy}
                        aria-busy={busy === `status:${deployment._id}:success`}
                        onClick={() => markStatus(deployment._id, 'success')}
                      >
                        Mark success
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        style={INLINE_BUTTON}
                        disabled={anyBusy}
                        aria-busy={busy === `status:${deployment._id}:failed`}
                        onClick={() => markStatus(deployment._id, 'failed')}
                      >
                        Mark failed
                      </button>
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <>
      {/* Set only when a reload failed: the page below is then the last good data. */}
      <ErrorMessage error={error} />

      <article>
        <header>
          <hgroup>
            <h2>{service.name}</h2>
            <p>{service.team}</p>
          </hgroup>
        </header>
        {service.description ? <p>{service.description}</p> : null}
        {service.repoUrl ? (
          <p>
            <a href={service.repoUrl} target="_blank" rel="noreferrer">
              {service.repoUrl}
            </a>
          </p>
        ) : null}
        <footer>
          <small>Added {formatDate(service.createdAt)}</small> ·{' '}
          <Link to={`/deploy?service=${service._id}`}>Record a deployment</Link>
        </footer>
      </article>

      <h3>Live now</h3>
      <div className="grid">
        {ENVIRONMENTS.map((env) => {
          const live = service.current?.[env];
          return (
            <article key={env}>
              <header>
                <strong>{env}</strong>
              </header>
              {live ? (
                <>
                  <p style={{ marginBottom: '0.25rem' }}>
                    <strong>{live.version}</strong>{' '}
                    {live.type === 'rollback' ? <StatusBadge value="rollback" /> : null}
                  </p>
                  <small>
                    {live.deployedBy} · {timeAgo(live.createdAt)}
                  </small>
                </>
              ) : (
                <small>Nothing deployed yet.</small>
              )}
            </article>
          );
        })}
      </div>

      <h3>Roll back</h3>
      <ErrorMessage error={rollbackError} />
      {liveEnvironments.length === 0 ? (
        <p>
          <small>Nothing is live yet, so there is nothing to roll back.</small>
        </p>
      ) : (
        liveEnvironments.map((env) => {
          const versions = options[env] ?? [];
          const form = forms[env] ?? {};
          return (
            <article key={env}>
              <header>
                <strong>{env}</strong> <small>live: {service.current[env].version}</small>
              </header>
              {versions.length === 0 ? (
                <small>No earlier version to roll back to.</small>
              ) : (
                <form onSubmit={(event) => submitRollback(event, env)}>
                  <label>
                    Target version
                    <select
                      value={form.targetVersion ?? ''}
                      onChange={(event) => setField(env, 'targetVersion', event.target.value)}
                      required
                      disabled={anyBusy}
                    >
                      <option value="">Choose a version…</option>
                      {versions.map((version) => (
                        <option key={version} value={version}>
                          {version}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Deployed by
                    <input
                      type="text"
                      value={form.deployedBy ?? ''}
                      onChange={(event) => setField(env, 'deployedBy', event.target.value)}
                      required
                      minLength={2}
                      maxLength={40}
                      disabled={anyBusy}
                    />
                  </label>
                  <label>
                    Notes
                    <input
                      type="text"
                      value={form.notes ?? ''}
                      onChange={(event) => setField(env, 'notes', event.target.value)}
                      maxLength={300}
                      disabled={anyBusy}
                    />
                  </label>
                  <button type="submit" disabled={anyBusy} aria-busy={busy === `rollback:${env}`}>
                    Roll back {env} to {form.targetVersion || '…'}
                  </button>
                </form>
              )}
            </article>
          );
        })
      )}

      <h3>History</h3>
      <div className="grid">
        <label>
          Environment
          <select
            value={environment}
            onChange={(event) => changeEnvironment(event.target.value)}
            disabled={anyBusy}
          >
            <option value="">All environments</option>
            {ENVIRONMENTS.map((env) => (
              <option key={env} value={env}>
                {env}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            value={status}
            onChange={(event) => changeStatus(event.target.value)}
            disabled={anyBusy}
          >
            <option value="">All statuses</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {value.replace('_', ' ')}
              </option>
            ))}
          </select>
        </label>
      </div>

      <ErrorMessage error={statusError} />
      <ErrorMessage error={historyError} />
      {renderHistory()}

      {history && history.items.length > 0 ? (
        <nav style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <button
            type="button"
            className="secondary"
            style={INLINE_BUTTON}
            disabled={anyBusy || historyLoading || history.page <= 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            Prev
          </button>
          <small>
            Page {history.page} of {Math.max(history.totalPages, 1)} · {history.total} deployment
            {history.total === 1 ? '' : 's'}
          </small>
          <button
            type="button"
            className="secondary"
            style={INLINE_BUTTON}
            disabled={anyBusy || historyLoading || history.page >= history.totalPages}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </button>
        </nav>
      ) : null}
    </>
  );
}
