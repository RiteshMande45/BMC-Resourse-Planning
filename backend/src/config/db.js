const { Pool, types } = require('pg');
require('dotenv').config();

// Return PostgreSQL DATE (OID 1082) columns as plain 'YYYY-MM-DD' strings
// so local server timezones (e.g. IST) never shift calendar dates by -1 day.
types.setTypeParser(1082, (val) => val);

const pool = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/bmc_resource_planning'
});

pool.on('connect', () => {
    // Database connected successfully
});

pool.on('error', (err) => {
    console.error('Unexpected error on idle database client', err);
});

module.exports = {
    query: (text, params) => pool.query(text, params),
    pool: pool,
    connect: (...args) => pool.connect(...args)
};
