// Local server: serves the static app and the same API that runs on Vercel.
//
//   npm run dev                 → http://127.0.0.1:8080
//   PORT=3000 npm run dev
//
// Database: DATABASE_URL from the environment or a .env file (e.g. your Neon
// connection string). Without one, an embedded Postgres in ./.data is used.
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;

// Minimal .env loader (KEY=value lines).
try {
  fs.readFileSync(path.join(ROOT, '.env'), 'utf8')
    .split(/\r?\n/)
    .forEach((line) => {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    });
} catch (e) {}

const { handle } = require('./api/_backend/app');
const db = require('./api/_backend/db');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.csv': 'text/csv',
};
// Never serve server code, config or local data as static files.
const BLOCKED = /^\/(api|node_modules|\.data|\.git|scripts)(\/|$)|^\/(\.env|package(-lock)?\.json|dev-server\.js|vercel\.json)$/i;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const m = url.pathname.match(/^\/api\/([a-z-]+)\/?$/);
  if (m) return handle(req, res, m[1]);

  let pathname = decodeURIComponent(url.pathname);
  if (pathname.endsWith('/')) pathname += 'index.html';
  if (BLOCKED.test(pathname)) {
    res.writeHead(404);
    return res.end('Not found');
  }
  const file = path.normalize(path.join(ROOT, pathname));
  if (!file.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end();
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not found');
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '127.0.0.1';
db.init()
  .then(async () => {
    const kind = await db.kind();
    server.listen(PORT, HOST, () => {
      console.log(`\n  simplepos is running at http://${HOST}:${PORT}`);
      console.log(`  database: ${kind === 'postgres' ? 'Postgres (DATABASE_URL)' : 'embedded (./.data) — set DATABASE_URL to use Neon'}\n`);
    });
  })
  .catch((e) => {
    console.error('Could not open the database:', e.message);
    process.exit(1);
  });
