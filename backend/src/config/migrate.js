const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({
    path: path.resolve(__dirname, '../../.env')
});
if (process.env.MIGRATION_DB_NAME !== 'bank_management_migration_test') {
    throw new Error('Migration runner must use the dedicated test database.');
}
const pool = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    database: process.env.MIGRATION_DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
});

const migrationsDirectory = path.resolve(
    __dirname,
    '../../../database/migrations'
);
async function runMigrations() {
    const client = await pool.connect();

    try {
        // Migration logic will go here
        await client.query(`
    CREATE TABLE IF NOT EXISTS public.schema_migrations (
        version VARCHAR(20) PRIMARY KEY,
        filename VARCHAR(255) NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
`);
const files = fs.readdirSync(migrationsDirectory)
    .filter(file => file.endsWith('.sql'))
    .sort();

    const versions = new Set();

for (const file of files) {
    const match = file.match(/^(\d{3,})_[a-z0-9_]+\.sql$/i);

    if (!match) {
        throw new Error(`Invalid migration filename: ${file}`);
    }

    const version = match[1];

    if (versions.has(version)) {
        throw new Error(`Duplicate migration version: ${version}`);
    }

    versions.add(version);
}
    const appliedResult = await client.query(
    'SELECT version FROM public.schema_migrations'
);

const appliedVersions = new Set(
    appliedResult.rows.map(row => row.version)
);
for (const file of files) {
    const version = file.split('_')[0];

    if (appliedVersions.has(version)) {
        console.log(`Skipping ${file}: already applied.`);
        continue;
    }
const sql = fs.readFileSync(
    path.join(migrationsDirectory, file),
    'utf8'
);

await client.query('BEGIN');

try {
    // Execute the migration SQL.
    await client.query(sql);

    // Record the successful migration.
    await client.query(
        `INSERT INTO public.schema_migrations (version, filename)
         VALUES ($1, $2)`,
        [version, file]
    );

    await client.query('COMMIT');
    appliedVersions.add(version);

    console.log(`Applied migration: ${file}`);
} catch (error) {
    await client.query('ROLLBACK');
    throw error;
}
}
    } finally {
        client.release();
    }
}

module.exports = runMigrations;
if (require.main === module) {
    runMigrations()
        .catch(error => {
            console.error('Migration failed:', error);
            process.exitCode = 1;
        })
        .finally(() => pool.end());
}