// One place for every API call. On a non-2xx response it throws an Error that
// carries the API's error.code and error.details, so pages can show them.
export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Cannot reach the server. Is it running?');
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = data?.error ?? {};
    throw new ApiError(res.status, err.code ?? 'UNKNOWN', err.message ?? `Request failed (${res.status})`, err.details);
  }
  return data;
}

// Drops empty filters so the URL only carries what was chosen.
function toQuery(params = {}) {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return entries.length ? `?${new URLSearchParams(entries)}` : '';
}

export const getOverview = () => request('/overview');
export const listServices = () => request('/services');
export const getService = (id) => request(`/services/${id}`);
export const createService = (body) => request('/services', { method: 'POST', body });
export const listDeployments = (params) => request(`/deployments${toQuery(params)}`);
export const createDeployment = (body) => request('/deployments', { method: 'POST', body });
export const updateDeploymentStatus = (id, status) =>
  request(`/deployments/${id}/status`, { method: 'PATCH', body: { status } });
export const rollback = (body) => request('/deployments/rollback', { method: 'POST', body });
