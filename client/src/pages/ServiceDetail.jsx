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
import Loading from '../components/Loading.jsx';
import Modal from '../components/Modal.jsx';
import Chips from '../components/Chips.jsx';
import { ENVIRONMENTS, STATUSES, formatDate, timeAgo } from '../utils/format.js';

const PAGE_SIZE = 10;

const ENV_FILTERS = [{ value: '', label: 'All' }, ...ENVIRONMENTS.map((env) => ({ value: env, label: env }))];

// Top edge colour of each environment card: what state is live there.
const ACCENT = {
  none: 'border-t-zinc-700',
  deploy: 'border-t-emerald-500',
  rollback: 'border-t-violet-500',
};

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
  // Which environment's rollback dialog is open, if any.
  const [rollbackEnv, setRollbackEnv] = useState(null);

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
      setRollbackEnv(null);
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

  if (loading) return <Loading label="Loading service…" />;
  if (!service) {
    return (
      <div className="space-y-4">
        <ErrorMessage error={error} />
        <Link to="/" className="btn-secondary">Back to overview</Link>
      </div>
    );
  }

  const closeRollback = () => {
    setRollbackEnv(null);
    setRollbackError(null);
  };

  function renderRollbackModal() {
    if (!rollbackEnv) return null;
    const env = rollbackEnv;
    const versions = options[env] ?? [];
    const form = forms[env] ?? {};
    return (
      <Modal
        title={`Roll back ${env}`}
        description={`Live now: ${service.current?.[env]?.version ?? 'nothing'}. Pick a version that previously succeeded in ${env}.`}
        onClose={closeRollback}
      >
        {versions.length === 0 ? (
          <p className="text-zinc-400">There's no earlier successful version in {env} to roll back to.</p>
        ) : (
          <form onSubmit={(event) => submitRollback(event, env)} className="space-y-4">
            <ErrorMessage error={rollbackError} />
            <div>
              <label className="field-label" htmlFor="rb-version">Target version</label>
              <select
                id="rb-version"
                className="field font-mono"
                value={form.targetVersion ?? ''}
                onChange={(event) => setField(env, 'targetVersion', event.target.value)}
                required
                disabled={anyBusy}
              >
                <option value="">Choose a version…</option>
                {versions.map((version) => (
                  <option key={version} value={version}>{version}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="rb-by">Deployed by</label>
              <input
                id="rb-by"
                className="field"
                value={form.deployedBy ?? ''}
                onChange={(event) => setField(env, 'deployedBy', event.target.value)}
                required
                minLength={2}
                maxLength={40}
                disabled={anyBusy}
                placeholder="sarthak"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="rb-notes">Reason <span className="text-zinc-600">(optional)</span></label>
              <input
                id="rb-notes"
                className="field"
                value={form.notes ?? ''}
                onChange={(event) => setField(env, 'notes', event.target.value)}
                maxLength={300}
                disabled={anyBusy}
                placeholder="Error rate spiked after the release"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={closeRollback}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={anyBusy}>
                {busy === `rollback:${env}` ? 'Rolling back…' : `Roll back to ${form.targetVersion || '…'}`}
              </button>
            </div>
          </form>
        )}
      </Modal>
    );
  }

  function renderHistory() {
    if (!history) return historyLoading ? <Loading label="Loading history…" /> : null;
    if (history.items.length === 0) {
      return <div className="card p-8 text-center text-zinc-400">No deployments match these filters.</div>;
    }

    return (
      <div className={`card overflow-x-auto transition-opacity ${historyLoading ? 'opacity-60' : ''}`}>
        <table className="w-full">
          <thead className="border-b border-zinc-800">
            <tr>
              <th className="th">Version</th>
              <th className="th">Environment</th>
              <th className="th">Status</th>
              <th className="th">Deployed</th>
              <th className="th">Notes</th>
              <th className="th"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/70">
            {history.items.map((deployment) => (
              <tr key={deployment._id} className="hover:bg-zinc-800/30">
                <td className="td">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[13px]">{deployment.version}</span>
                    {deployment.type === 'rollback' && <StatusBadge value="rollback" />}
                  </div>
                  {deployment.commitSha && <p className="mt-0.5 font-mono text-xs text-zinc-500">{deployment.commitSha.slice(0, 7)}</p>}
                </td>
                <td className="td capitalize text-zinc-300">{deployment.environment}</td>
                <td className="td"><StatusBadge value={deployment.status} /></td>
                <td className="td">
                  <p className="text-zinc-300">{deployment.deployedBy}</p>
                  <p className="text-xs text-zinc-500" title={formatDate(deployment.createdAt)}>{timeAgo(deployment.createdAt)}</p>
                </td>
                <td className="td max-w-xs text-zinc-400">
                  {deployment.rollbackFrom && <p className="text-xs text-violet-300">Rolled back from {deployment.rollbackFrom}</p>}
                  {deployment.notes || (!deployment.rollbackFrom && <span className="text-zinc-600">—</span>)}
                </td>
                <td className="td text-right">
                  {deployment.status === 'in_progress' && (
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        disabled={anyBusy}
                        onClick={() => markStatus(deployment._id, 'success')}
                      >
                        {busy === `status:${deployment._id}:success` ? 'Saving…' : 'Mark success'}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        disabled={anyBusy}
                        onClick={() => markStatus(deployment._id, 'failed')}
                      >
                        {busy === `status:${deployment._id}:failed` ? 'Saving…' : 'Mark failed'}
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Set only when a reload failed: the page below is then the last good data. */}
      <ErrorMessage error={error} />

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs text-zinc-500">
            <Link to="/" className="hover:text-zinc-300">Overview</Link> / service
          </p>
          <div className="mt-1 flex items-center gap-3">
            <h1 className="font-mono text-2xl font-semibold tracking-tight">{service.name}</h1>
            <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs text-zinc-300">{service.team}</span>
          </div>
          {service.description && <p className="mt-1 text-zinc-400">{service.description}</p>}
        </div>
        <div className="flex gap-2">
          {service.repoUrl && (
            <a href={service.repoUrl} target="_blank" rel="noreferrer" className="btn-secondary">
              Repository ↗
            </a>
          )}
          <Link to={`/deploy?service=${service._id}`} className="btn-primary">
            <span aria-hidden="true">+</span> Record deployment
          </Link>
        </div>
      </div>

      <section>
        <h2 className="mb-3 text-sm font-medium text-zinc-400">Live now</h2>
        <div className="grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
          {ENVIRONMENTS.map((env, index) => {
            const live = service.current?.[env];
            const accent = ACCENT[live ? live.type : 'none'];
            return [
              index > 0 && (
                <div key={`${env}-arrow`} className="hidden items-center text-zinc-600 md:flex" aria-hidden="true">→</div>
              ),
              <div key={env} className={`card border-t-2 p-4 ${accent}`}>
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{env}</p>
                {live ? (
                  <>
                    <div className="mt-2 flex items-center gap-2">
                      <span className="font-mono text-xl font-semibold">{live.version}</span>
                      {live.type === 'rollback' && <StatusBadge value="rollback" />}
                    </div>
                    <p className="mt-1 text-xs text-zinc-500">{live.deployedBy} · {timeAgo(live.createdAt)}</p>
                    <button
                      type="button"
                      className="btn-secondary btn-sm mt-4"
                      disabled={anyBusy}
                      onClick={() => {
                        setRollbackError(null);
                        setRollbackEnv(env);
                      }}
                    >
                      ↩ Roll back
                    </button>
                  </>
                ) : (
                  <p className="mt-2 text-zinc-600">Not deployed yet</p>
                )}
              </div>,
            ];
          })}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-zinc-400">Deployment history</h2>
          <div className="flex flex-wrap items-center gap-3">
            <Chips options={ENV_FILTERS} value={environment} onChange={changeEnvironment} disabled={anyBusy} />
            <select
              className="field w-auto py-1 text-xs"
              value={status}
              onChange={(event) => changeStatus(event.target.value)}
              disabled={anyBusy}
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              {STATUSES.map((value) => (
                <option key={value} value={value}>{value.replace('_', ' ')}</option>
              ))}
            </select>
          </div>
        </div>

        <ErrorMessage error={statusError} />
        <ErrorMessage error={historyError} />
        {renderHistory()}

        {history && history.items.length > 0 && (
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>
              {history.total} deployment{history.total === 1 ? '' : 's'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={anyBusy || historyLoading || history.page <= 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                ‹ Prev
              </button>
              <span>Page {history.page} of {Math.max(history.totalPages, 1)}</span>
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={anyBusy || historyLoading || history.page >= history.totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Next ›
              </button>
            </div>
          </div>
        )}
      </section>

      {renderRollbackModal()}
    </div>
  );
}
