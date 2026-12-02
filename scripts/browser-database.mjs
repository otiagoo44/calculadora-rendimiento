import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { preview } from 'vite';

// Exercise the built app and its real handler against disposable PostgreSQL.
export async function startBrowserCheck() {
  const pg = new PGlite();
  await pg.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  const folder = new URL('../supabase/migrations/', import.meta.url);
  for (const file of (await readdir(folder)).sort()) await pg.exec(await readFile(new URL(file, folder), 'utf8'));
  const token = randomBytes(32).toString('hex');
  await pg.query('insert into cancha_private.server_access values (true, $1)', [createHash('sha256').update(token).digest('hex')]);
  await pg.exec('set role anon');
  const rest = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.method !== 'POST' || !['/rest/v1/rpc/cancha_registro','/rest/v1/rpc/cancha_import_player'].includes(req.url)) { res.writeHead(404); return res.end('null'); }
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const { token, operation, payload } = JSON.parse(Buffer.concat(chunks).toString());
      const { rows } = req.url.endsWith('/cancha_import_player')
        ? await pg.query('select public.cancha_import_player($1,$2::jsonb) as response', [token, payload])
        : await pg.query('select public.cancha_registro($1,$2,$3::jsonb) as response', [token, operation, payload]);
      res.end(JSON.stringify(rows[0].response));
    } catch (error) {
      res.statusCode = /^PT\d{3}$/.test(error.code) ? Number(error.code.slice(2)) : 500;
      res.end('null');
    }
  });
  await new Promise((resolve) => rest.listen(0, '127.0.0.1', resolve));
  Object.assign(process.env, {
    SUPABASE_URL: 'http://127.0.0.1:' + rest.address().port, SUPABASE_PUBLISHABLE_KEY: 'isolated',
    CANCHA_SERVER_TOKEN: token, ACCESS_LINK_SECRET: randomBytes(32).toString('hex'),
  });
  const app = await preview({ preview: { host: '127.0.0.1', port: 0 } });
  const url = 'http://127.0.0.1:' + app.httpServer.address().port + '/';
  return { url, link: url + '#acceso=' + process.env.ACCESS_LINK_SECRET, async close() {
    await new Promise((resolve) => app.httpServer.close(resolve));
    await new Promise((resolve) => rest.close(resolve));
    await pg.close();
  } };
}
