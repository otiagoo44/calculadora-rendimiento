import { defaultTalk } from './talk.js';
let linkToken;

export function takePrivateLink() {
  const incoming = new URLSearchParams(location.hash.slice(1)).get('acceso');
  if (incoming) {
    linkToken = incoming;
    history.replaceState(null, '', location.pathname + location.search);
  }
  return linkToken;
}

async function api(method = 'GET', body, query = '') {
  const options = body ? {
    method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' },
  } : { method };
  const response = await fetch('/api/registro' + query, { ...options, cache: 'no-store', signal: AbortSignal.timeout(12_000) });
  const result = await response.json().catch(() => { throw new Error('La conexión con el registro se interrumpió. Volvé a intentar.'); });
  if (!response.ok) {
    throw Object.assign(new Error(result.error || 'No se pudo conectar con el registro.'), {
      status: response.status, fields: result.fields,
    });
  }
  return result;
}

export async function loadRecords() {
  const token = takePrivateLink();
  if (token) {
    try {
      await api('POST', { action: 'access', token });
    } catch (failure) {
      if (failure.status === 401) linkToken = null;
      throw failure;
    }
    linkToken = null;
  }
  return (await api()).records;
}

export const saveRecord = async (input) => (await api('POST', input)).record;
export const closeAccess = () => api('POST', { action: 'close' });
export const loadTalk = async () => (await api('GET', undefined, '?charla=1')).talk ?? defaultTalk;
export const saveTalk = async (talk) => (await api('POST', { action: 'save-talk', talk })).talk;
export const loadPerformance = async () => (await api('GET', undefined, '?rendimiento=1')).records;
export const savePerformance = async (input) => (await api('POST', { ...input, action: 'save-performance' })).record;
export const previewDelete = async (ci) => (await api('POST', { action: 'delete-preview', ci })).snapshot;
export const deletePlayer = (ci, snapshot) => api('POST', { action: 'delete-player', ci, snapshot });
export const importPlayer = (item) => api('POST', { action: 'import-player', ci: item.ci, tests: item.tests,
  measures: item.measures.map((row) => ({ ...row, height: row.heightCm, weight: row.weightKg, waist: row.waistCm })),
});
