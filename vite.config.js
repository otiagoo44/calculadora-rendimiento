import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import handler from './api/registro.js';

function serveRegistry(server) {
  server.middlewares.use(async (req, res, next) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname !== '/api/registro' && url.pathname !== '/api/acceso-local') return next();
    res.status = (code) => { res.statusCode = code; return res; };
    res.json = (value) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(value)); };
    try {
      req.query = Object.fromEntries(url.searchParams);
      if (url.pathname === '/api/acceso-local') {
        // Only the local operator of this Vite process can open the registry here.
        const host = req.headers.host;
        if (req.method !== 'POST' || !/^127\.0\.0\.1:\d+$/.test(host) ||
            req.socket.remoteAddress !== '127.0.0.1' || req.headers.origin !== 'http://' + host ||
            req.headers['sec-fetch-site'] !== 'same-origin' || req.headers['content-type'] !== 'application/json') {
          return res.status(403).json({ error: 'Acceso local restringido.' });
        }
        req.body = { action: 'access', token: process.env.ACCESS_LINK_SECRET };
      } else if (req.method === 'POST') {
        let size = 0;
        const chunks = [];
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 64_000) return res.status(413).json({ error: 'Solicitud demasiado grande.' });
          chunks.push(chunk);
        }
        try { req.body = JSON.parse(Buffer.concat(chunks).toString()); }
        catch { return res.status(400).json({ error: 'Solicitud inválida.' }); }
      }
      await handler(req, res);
    } catch {
      res.status(503).json({ error: 'El registro no está disponible. Volvé a intentar.' });
    }
  });
}
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['SUPABASE_', 'ACCESS_LINK_SECRET', 'CANCHA_SERVER_TOKEN']);
  for (const [key, value] of Object.entries(env)) process.env[key] ??= value;
  return {
    plugins: [react(), { name: 'registro-local', configureServer: serveRegistry, configurePreviewServer: serveRegistry }],
    server: { host: '127.0.0.1', port: 4176, strictPort: true },
    preview: { host: '127.0.0.1', port: 4176, strictPort: true },
  };
});
