require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const { pool } = require('../config/db');

async function ensureDatabaseExists() {
  const connStr = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/bmc_resource_planning';
  const url = new URL(connStr);
  const targetDb = url.pathname.replace(/^\//, '');
  if (!targetDb) return;

  url.pathname = '/postgres';
  const adminPool = new Pool({ connectionString: url.toString() });
  try {
    const check = await adminPool.query('SELECT 1 FROM pg_database WHERE datname = $1', [targetDb]);
    if (check.rows.length === 0) {
      const safeName = targetDb.replace(/[^a-zA-Z0-9_]/g, '');
      await adminPool.query(`CREATE DATABASE "${safeName}"`);
      console.log(`✓ Created database: ${safeName}`);
    }
  } finally {
    await adminPool.end();
  }
}

async function migrate() {
  await ensureDatabaseExists();

  const migrationsDir = path.join(__dirname, 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const client = await pool.connect();
  try {
    for (const file of files) {
      const fullPath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(fullPath, 'utf8');
      console.log(`Running migration: ${file}`);
      await client.query(sql);
      console.log(`✓ Completed: ${file}`);
    }
    console.log('All database migrations applied successfully.');
  } finally {
    client.release();
    await pool.end();
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err.stack || err.message || err);
  process.exit(1);
});
