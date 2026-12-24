import './src/config/env.js';
import app from './src/app.js';
import { describeDbError, verifyDbConnection } from './src/config/db.js';

const port = Number(process.env.PORT || 5000);
const host = process.env.DB_HOST || 'localhost';
const dbPort = Number(process.env.DB_PORT || 3306);
const dbName = process.env.DB_NAME || 'project_948_devops';

app.listen(port, async () => {
  console.log(`Project 948 API listening at http://localhost:${port}`);
  try {
    const info = await verifyDbConnection();
    console.log(`MySQL connected: ${info.db || dbName} on ${host}:${dbPort} (MySQL ${info.version})`);
  } catch (error) {
    console.error(
      `MySQL connection check failed for ${dbName} on ${host}:${dbPort} (${error?.code || 'UNKNOWN'}): ${describeDbError(error)}`
    );
  }
});
