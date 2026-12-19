import { defaultTalk } from './talk.js';
let linkToken;

function takePrivateLink() {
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

export async function loadRecords(privateInput) {
  if (privateInput != null) {
    const value = privateInput.trim();
    const fragment = value.includes('#') ? value.slice(value.indexOf('#') + 1) : value;
    linkToken = new URLSearchParams(fragment).get('acceso') ?? (value.includes('://') ? '' : value);
    if (!linkToken) throw Object.assign(new Error('Pegá el enlace privado completo, incluido lo que sigue de #acceso=.'), { status: 401 });
  }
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
  try { return (await api()).records; } catch (error) {
    if (token && error.status === 401) error.message = 'El enlace es válido, pero este navegador no conservó la sesión. Probá abrirlo en tu navegador habitual.';
    throw error;
  }
}

export const saveRecord = async (input) => (await api('POST', input)).record;
export const closeAccess = () => api('POST', { action: 'close' });
export const loadTalk = async () => (await api('GET', undefined, '?charla=1')).talk ?? defaultTalk;
export const saveTalk = async (talk) => (await api('POST', { action: 'save-talk', talk })).talk;
export const loadPerformance = async (ci) => (await api('GET', undefined, '?rendimiento=1' + (ci ? '&ci=' + encodeURIComponent(ci) : ''))).records;
export const savePerformance = async (input) => (await api('POST', { ...input, action: 'save-performance' })).record;
export const previewDelete = async (ci) => (await api('POST', { action: 'delete-preview', ci })).snapshot;
export const deletePlayer = (ci, snapshot) => api('POST', { action: 'delete-player', ci, snapshot });
export const importPlayer = (item) => api('POST', { action: 'import-player', ci: item.ci, tests: item.tests,
  measures: item.measures.map((row) => ({ ...row, height: row.heightCm, weight: row.weightKg, waist: row.waistCm })),
});
export const loadGoalSettings = async (ci) => (await api('GET', undefined, '?metas=1' + (ci ? '&ci=' + encodeURIComponent(ci) : ''))).settings;
export const saveGoalSettings = async (ci, goals) => (await api('POST', { action: 'save-goals', ci, goals })).settings;
