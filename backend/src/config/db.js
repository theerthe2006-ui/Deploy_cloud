import './env.js';
import mysql from 'mysql2/promise';

export function getDbConfig(includeDatabase = true) {
  const config = {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    connectTimeout: 10000,
    enableKeepAlive: true,
    charset: 'utf8mb4',
  };
  if (includeDatabase) {
    config.database = process.env.DB_NAME || 'project_948_devops';
  }
  return config;
}

export function describeDbError(error) {
  const code = error?.code;
  switch (code) {
    case 'ECONNREFUSED':
      return 'Could not connect to MySQL server. Verify the MySQL service is running and DB_HOST/DB_PORT are correct.';
    case 'ENOTFOUND':
      return 'MySQL host could not be resolved. Check DB_HOST in your environment configuration.';
    case 'ETIMEDOUT':
      return 'Connection to MySQL server timed out. Check network connectivity and DB_HOST/DB_PORT.';
    case 'ER_ACCESS_DENIED_ERROR':
      return 'MySQL rejected the configured credentials. Verify DB_USER and DB_PASSWORD in backend/.env.';
    case 'ER_BAD_DB_ERROR':
      return 'Configured database does not exist. Run "npm run db:init" inside backend/.';
    case 'ER_NOT_SUPPORTED_AUTH_MODE':
      return 'MySQL authentication mode is not supported by the client configuration.';
    default:
      return 'Database connection is currently unavailable.';
  }
}

export const pool = mysql.createPool(getDbConfig(true));

export async function verifyDbConnection() {
  const [rows] = await pool.query('SELECT DATABASE() AS db, VERSION() AS version');
  return rows[0];
}
