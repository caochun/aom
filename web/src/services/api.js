import axios from 'axios'

const client = axios.create({ baseURL: '/api/v1' })

// ── Existing endpoints ──────────────────────────────────────────────────────

export const listApps = () =>
  client.get('/apps').then(r => r.data)

export const listEnvs = (app) =>
  client.get(`/apps/${encodeURIComponent(app)}/envs`).then(r => r.data)

export const getGraph = (app, env) =>
  client.get('/graph', { params: { app, env } }).then(r => r.data)

export const getArch = (app) =>
  client.get(`/apps/${encodeURIComponent(app)}/arch`).then(r => r.data)

export const getDeployEnv = (app, env) =>
  client.get(`/apps/${encodeURIComponent(app)}/envs/${encodeURIComponent(env)}`).then(r => r.data)

export const getState = (app, env) =>
  client.get('/state', { params: { app, env } }).then(r => r.data)

export const getPlan = (app, env, force = false) =>
  client.post('/plan', null, { params: { app, env, force } }).then(r => r.data)

export const postApply = (app, env, dryRun = false, force = false) =>
  client.post('/apply', null, { params: { app, env, dryRun, force } }).then(r => r.data)

export const listPipelines = () =>
  client.get('/pipelines').then(r => r.data)

// ── New endpoints (mock fallback handled by useApi hook) ────────────────────

export const getReconciliation = (app, env) =>
  client.get(`/apps/${encodeURIComponent(app)}/envs/${encodeURIComponent(env)}/reconciliation`).then(r => r.data)

export const getTimeline = (app, env, params = {}) =>
  client.get(`/apps/${encodeURIComponent(app)}/envs/${encodeURIComponent(env)}/timeline`, { params }).then(r => r.data)

export const getMetrics = (app, env) =>
  client.get(`/apps/${encodeURIComponent(app)}/envs/${encodeURIComponent(env)}/metrics`).then(r => r.data)

// ── Change management ─────────────────────────────────────────────────────

const enc = encodeURIComponent

export const getChanges = (app, status) =>
  client.get(`/apps/${enc(app)}/changes`, { params: status ? { status } : {} }).then(r => r.data)

export const getChange = (app, id) =>
  client.get(`/apps/${enc(app)}/changes/${enc(id)}`).then(r => r.data)

export const createChange = (app, body) =>
  client.post(`/apps/${enc(app)}/changes`, body).then(r => r.data)

export const updateChange = (app, id, body) =>
  client.put(`/apps/${enc(app)}/changes/${enc(id)}`, body).then(r => r.data)

export const submitChange = (app, id) =>
  client.post(`/apps/${enc(app)}/changes/${enc(id)}/submit`).then(r => r.data)

export const approveChange = (app, id, body) =>
  client.post(`/apps/${enc(app)}/changes/${enc(id)}/approve`, body).then(r => r.data)

export const rejectChange = (app, id, body) =>
  client.post(`/apps/${enc(app)}/changes/${enc(id)}/reject`, body).then(r => r.data)

export const applyChange = (app, id) =>
  client.post(`/apps/${enc(app)}/changes/${enc(id)}/apply`).then(r => r.data)

export const verifyChange = (app, id) =>
  client.post(`/apps/${enc(app)}/changes/${enc(id)}/verify`).then(r => r.data)

export const addChangeComment = (app, id, body) =>
  client.post(`/apps/${enc(app)}/changes/${enc(id)}/comments`, body).then(r => r.data)
