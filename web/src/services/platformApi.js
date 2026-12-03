import { request } from './http.js';

const p = (path, opts = {}) => request(`/api/platform${path}`, { as: 'platform', ...opts });

export const platformApi = {
  stats: (signal) => p('/stats', { signal }),
  orgs: async (signal) => (await p('/orgs', { signal })).organizations || [],
  plans: async (signal) => (await p('/plans', { signal })).plans || [],
  createOrg: (body) => p('/orgs', { method: 'POST', json: body }),
  setOrgPlan: (id, plan) => p(`/orgs/${id}`, { method: 'PATCH', json: { plan } }),
  setOrgStatus: (id, action) => p(`/orgs/${id}/${action}`, { method: 'POST' }), // suspend | activate
  resetOwnerPassword: (id, password) => p(`/orgs/${id}/owner/reset-password`, { method: 'POST', json: { password } }),
  deleteOrg: (id, confirmSlug) => p(`/orgs/${id}`, { method: 'DELETE', json: { confirmSlug } }),
  savePlan: (key, body) => p(`/plans/${key}`, { method: 'PUT', json: body }),
};
