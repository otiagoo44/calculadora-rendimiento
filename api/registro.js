import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import { validateControl } from '../src/lib/composition.js';
import { metrics, validateGoals, validatePerformance } from '../src/lib/performance.js';
import { validateTalk } from '../src/lib/talk.js';

const cookieName = '__Host-cancha';
const sessionSeconds = 60 * 60 * 24 * 7;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const digest = (value) => createHash('sha256').update(value).digest();
const matches = (left, right) => timingSafeEqual(digest(left), digest(right));
const sign = (value, secret) => createHmac('sha256', secret).update('cancha-session:' + value).digest('base64url');

function hasSession(req, secret) {
  const cookie = req.headers.cookie?.split(';').map((item) => item.trim()).find((item) => item.startsWith(cookieName + '='));
  const [expires, signature] = cookie?.slice(cookieName.length + 1).split('.') ?? [];
  return /^\d{10}$/.test(expires ?? '') && Number(expires) > Date.now() / 1000 &&
    signature && matches(signature, sign(expires, secret));
}

async function database(operation, payload = {}) {
  const importing = operation === 'import-player';
  const rpc = importing ? 'cancha_import_player' : 'cancha_registro';
  const result = await fetch(new URL('/rest/v1/rpc/' + rpc, process.env.SUPABASE_URL), {
    method: 'POST',
    headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: process.env.CANCHA_SERVER_TOKEN, operation: importing ? undefined : operation, payload }),
    signal: AbortSignal.timeout(8000),
  });
  if (!result.ok) throw Object.assign(new Error('Error de base de datos'), { status: result.status });
  return result.json();
}

async function listRecords(operation, ci) {
  const records = [];
  let after = 0;
  while (true) {
    const page = await database(operation, { after, ci });
    records.push(...page);
    if (page.length < 300) return records;
    after = page.at(-1).id;
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Vary', 'Cookie');
  const secret = process.env.ACCESS_LINK_SECRET;
  if (!secret || secret.length < 32 || !process.env.SUPABASE_URL || !process.env.SUPABASE_PUBLISHABLE_KEY || !process.env.CANCHA_SERVER_TOKEN) {
    return res.status(503).json({ error: 'El registro compartido todavía está en configuración.' });
  }
  if (req.method === 'POST' && !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) {
    return res.status(415).json({ error: 'Formato inválido.' });
  }
  const body = req.body;
  if (req.method === 'POST' && body?.action === 'access') {
    if (typeof body.token !== 'string' || body.token.length !== secret.length || !matches(body.token, secret)) {
      return res.status(401).json({ error: 'El enlace privado no es válido.' });
    }
    const expires = String(Math.floor(Date.now() / 1000) + sessionSeconds);
    res.setHeader('Set-Cookie', cookieName + '=' + expires + '.' + sign(expires, secret) +
      '; Max-Age=' + sessionSeconds + '; Secure; HttpOnly; SameSite=Strict; Path=/');
    return res.status(200).json({ ok: true });
  }
  if (req.method === 'GET' && req.query?.charla === '1') {
    try {
      const content = await database('talk');
      return res.status(200).json({ talk: validateTalk(content) });
    } catch {
      return res.status(503).json({ error: 'La charla actualizada todavía no está disponible.' });
    }
  }
  if (!hasSession(req, secret)) return res.status(401).json({ error: 'Abrí el enlace privado que te compartieron.' });
  if (req.method === 'POST' && body?.action === 'close') {
    res.setHeader('Set-Cookie', cookieName + '=; Max-Age=0; Secure; HttpOnly; SameSite=Strict; Path=/');
    return res.status(200).json({ ok: true });
  }
  try {
    if (req.method === 'GET') {
      const ci = req.query?.ci;
      if (ci !== undefined && (typeof ci !== 'string' || !/^\d{4,12}$/.test(ci))) return res.status(400).json({ error: 'CI inválida.' });
      if (req.query?.metas === '1') return res.status(200).json({ settings: await database('goal-settings', { ci }) });
      const records = await listRecords(req.query?.rendimiento === '1' ? 'performance' : 'measurements', ci);
      return res.status(200).json({ records });
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      return res.status(405).json({ error: 'Método inválido.' });
    }
    if (body?.action === 'save-goals') {
      const choices = body.goals && Object.keys(body.goals);
      if (!/^\d{4,12}$/.test(body.ci) || !choices?.length || choices.some((key) => !Object.hasOwn(metrics, key))) {
        return res.status(400).json({ error: 'Elegí el jugador y las metas a actualizar.' });
      }
      const { goals, errors } = validateGoals(body.goals);
      if (Object.keys(errors).length) return res.status(422).json({ error: 'Revisá las metas.', fields: errors });
      const updates = Object.fromEntries(choices.map((key) => [key, goals[key] ?? null]));
      const settings = await database('save-goals', { ci: body.ci, goals: updates });
      return res.status(200).json({ settings });
    }
    if (body?.action === 'save-talk') {
      const talk = validateTalk(body.talk);
      if (!talk) return res.status(422).json({ error: 'Completá el texto de todos los campos de la charla.' });
      await database('save-talk', talk);
      return res.status(200).json({ talk });
    }
    if (body?.action === 'import-player') {
      if (!Array.isArray(body.measures) || !Array.isArray(body.tests) || !/^\d{4,12}$/.test(body.ci) ||
          body.measures.length + body.tests.length === 0) return res.status(400).json({ error: 'La ficha está incompleta.' });
      const payload = { measures: [], tests: [] };
      for (const type of ['measures', 'tests']) {
        for (const row of body[type]) {
          const validated = row && (type === 'measures' ? validateControl(row) : validatePerformance(row));
          if (!validated?.record || validated.record.ci !== body.ci || !uuid.test(row.requestId)) {
            return res.status(422).json({ error: 'Hay un control inválido. Los datos siguen en este navegador.' });
          }
          payload[type].push(validated.record);
        }
      }
      await database('import-player', payload);
      return res.status(200).json({ ok: true });
    }
    if (body?.action === 'delete-preview' || body?.action === 'delete-player') {
      if (typeof body.ci !== 'string' || !/^\d{4,12}$/.test(body.ci)) return res.status(400).json({ error: 'CI inválida.' });
      const snapshot = await database(body.action, { ci: body.ci, snapshot: body.snapshot });
      return res.status(200).json({ snapshot });
    }
    if (!body || !uuid.test(body.requestId ?? '')) return res.status(400).json({ error: 'Solicitud inválida.' });
    const performance = body.action === 'save-performance';
    const { errors, record } = performance ? validatePerformance(body) : validateControl(body);
    if (errors) return res.status(422).json({ error: 'Revisá los datos ingresados.', fields: errors });
    const id = await database(performance ? 'save-performance' : 'save-measurement', record);
    return res.status(200).json({ record: performance ? { ...record, id } : record });
  } catch (error) {
    if (error.status === 404) return res.status(404).json({ error: 'La ficha ya no existe. Actualizá la planilla.' });
    if (error.status === 409 && body?.action === 'delete-player') {
      return res.status(409).json({ error: 'La ficha cambió. Volvé a revisar qué se va a eliminar.' });
    }
    if (error.status === 422) return res.status(422).json({ error: 'Revisá el jugador y la edad al realizar la prueba.' });
    if (error.status === 409) {
      return res.status(409).json({ error: 'Ya se guardó esa CI o ese intento con otros datos. Revisá la planilla.' });
    }
    return res.status(503).json({ error: 'El acceso está habilitado. La base de datos no responde en este momento. Volvé a intentar.' });
  }
}
