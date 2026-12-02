// Creates all tables (safe to re-run) and checks the connection.
//   npm run db:setup
'use strict';
require('./env');
const db = require('../api/_backend/db');

(async () => {
  await db.init();
  const kind = await db.kind();
  const v = await db.one('SELECT version() AS v');
  const tables = await db.q(`SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = 'public'`);
  console.log(`Connected: ${kind === 'postgres' ? 'Postgres via DATABASE_URL' : 'embedded ./.data'} — ${String(v.v).split(',')[0]}`);
  console.log(`Schema ready (${tables[0].n} tables).`);
  console.log('Next: npm run db:seed   (demo data)   or open /register.html to create a business.');
  process.exit(0);
})().catch((e) => {
  console.error('Database setup failed:', e.message);
  process.exit(1);
});
