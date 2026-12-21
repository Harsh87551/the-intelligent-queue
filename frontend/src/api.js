const rawBase = import.meta.env.VITE_API_BASE?.trim().replace(/\/$/, '');
const API_BASE = import.meta.env.DEV
  ? '/api'
  : rawBase
  ? `${rawBase}/api`
  : '/api';

export function getToken() {
  return localStorage.getItem('iq_token');
}

export function setAuth(token, user) {
  localStorage.setItem('iq_token', token);
  localStorage.setItem('iq_user', JSON.stringify(user));
}

export function clearAuth() {
  localStorage.removeItem('iq_token');
  localStorage.removeItem('iq_user');
}

export function getSavedUser() {
  try {
    const raw = localStorage.getItem('iq_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  register: (payload) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  adminExists: () => request('/auth/admin-exists'),
  getMe: () => request('/auth/me'),
  getTestTypes: () => request('/queue/test-types'),
  getLiveQueue: () => request('/queue/live'),
  trackToken: (tokenCode) => request(`/queue/track/${encodeURIComponent(tokenCode)}`),
  checkIn: (payload) =>
    request('/queue/check-in', { method: 'POST', body: JSON.stringify(payload) }),
  callNext: (resourceId) =>
    request(`/queue/resources/${resourceId}/call-next`, { method: 'POST' }),
  startStep: (stepId) => request(`/queue/steps/${stepId}/start`, { method: 'POST' }),
  completeStep: (stepId) => request(`/queue/steps/${stepId}/complete`, { method: 'POST' }),
  delayStep: (stepId, minutes = 15) =>
    request(`/queue/steps/${stepId}/delay`, { method: 'POST', body: JSON.stringify({ minutes }) }),
  holdStep: (stepId) => request(`/queue/steps/${stepId}/hold`, { method: 'POST' }),
  returnHoldStep: (stepId) => request(`/queue/steps/${stepId}/return-hold`, { method: 'POST' }),
  escalateUrgent: (visitId) => request(`/queue/visits/${visitId}/urgent`, { method: 'POST' }),
  getResources: () => request('/resources'),
  createResource: (payload) =>
    request('/resources', { method: 'POST', body: JSON.stringify(payload) }),
  createTestType: (payload) =>
    request('/queue/test-types', { method: 'POST', body: JSON.stringify(payload) }),
  updateResourceStatus: (id, payload) =>
    request(`/resources/${id}/status`, { method: 'PATCH', body: JSON.stringify(payload) }),
  getAnalytics: () => request('/analytics'),
  simulateSurge: () => request('/simulator/surge', { method: 'POST' }),
  simulateEquipmentFailure: () => request('/simulator/equipment-failure', { method: 'POST' }),
  simulateDoctorDelay: () => request('/simulator/doctor-delay', { method: 'POST' }),
  resetDemo: () => request('/simulator/reset', { method: 'POST' })
};
