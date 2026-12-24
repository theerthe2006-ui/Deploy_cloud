import '../config/env.js';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { describeDbError, getDbConfig } from '../config/db.js';

const dbName = process.env.DB_NAME || 'project_948_devops';
if (!/^[A-Za-z0-9_]+$/.test(dbName)) throw new Error('DB_NAME may contain only letters, numbers and underscores.');

const connection = await mysql.createConnection(getDbConfig(false));
try {
  await connection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await connection.changeUser({ database: dbName });

  const statements = [
`CREATE TABLE IF NOT EXISTS users (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 name VARCHAR(100) NOT NULL,
 email VARCHAR(190) NOT NULL UNIQUE,
 password_hash VARCHAR(255) NOT NULL,
 role ENUM('admin','developer') NOT NULL DEFAULT 'developer',
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB`,
`CREATE TABLE IF NOT EXISTS projects (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 owner_id BIGINT UNSIGNED NOT NULL,
 name VARCHAR(140) NOT NULL,
 repository_url VARCHAR(500) NULL,
 description TEXT NULL,
 environment ENUM('development','staging','production') NOT NULL DEFAULT 'development',
 status ENUM('active','paused','archived') NOT NULL DEFAULT 'active',
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 CONSTRAINT fk_projects_owner FOREIGN KEY (owner_id) REFERENCES users(id),
 INDEX idx_projects_status (status), INDEX idx_projects_owner (owner_id)
) ENGINE=InnoDB`,
`CREATE TABLE IF NOT EXISTS pipelines (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 project_id BIGINT UNSIGNED NOT NULL,
 triggered_by BIGINT UNSIGNED NOT NULL,
 branch_name VARCHAR(120) NOT NULL DEFAULT 'main',
 commit_hash VARCHAR(64) NULL,
 image_tag VARCHAR(160) NULL,
 status ENUM('queued','running','success','failed','cancelled') NOT NULL DEFAULT 'queued',
 duration_seconds INT UNSIGNED NULL,
 started_at TIMESTAMP NULL,
 finished_at TIMESTAMP NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_pipelines_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
 CONSTRAINT fk_pipelines_user FOREIGN KEY (triggered_by) REFERENCES users(id),
 INDEX idx_pipelines_status (status), INDEX idx_pipelines_created (created_at)
) ENGINE=InnoDB`,
`CREATE TABLE IF NOT EXISTS deployments (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 project_id BIGINT UNSIGNED NOT NULL,
 pipeline_id BIGINT UNSIGNED NULL,
 deployed_by BIGINT UNSIGNED NOT NULL,
 environment ENUM('development','staging','production') NOT NULL,
 image_tag VARCHAR(160) NOT NULL,
 status ENUM('pending','deploying','healthy','failed','rolled_back') NOT NULL DEFAULT 'pending',
 endpoint_url VARCHAR(500) NULL,
 notes TEXT NULL,
 deployed_at TIMESTAMP NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_deploy_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
 CONSTRAINT fk_deploy_pipeline FOREIGN KEY (pipeline_id) REFERENCES pipelines(id) ON DELETE SET NULL,
 CONSTRAINT fk_deploy_user FOREIGN KEY (deployed_by) REFERENCES users(id),
 INDEX idx_deploy_status (status), INDEX idx_deploy_env (environment)
) ENGINE=InnoDB`,
`CREATE TABLE IF NOT EXISTS activity_logs (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT UNSIGNED NULL,
 action VARCHAR(120) NOT NULL,
 details VARCHAR(500) NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
 INDEX idx_activity_created (created_at)
) ENGINE=InnoDB`
  ];
  for (const sql of statements) await connection.query(sql);

  const [admins] = await connection.execute("SELECT id FROM users WHERE role='admin' LIMIT 1");
  if (admins.length === 0) {
    const hash = await bcrypt.hash('Admin@12345', 12);
    await connection.execute(
      "INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,'admin')",
      ['Local Administrator', 'admin@devops.local', hash]
    );
    console.log('Created default admin: admin@devops.local (change its password after login).');
  } else {
    console.log('Administrator already exists; no account was duplicated.');
  }
  console.log(`Database "${dbName}" and required tables are ready. Existing data was preserved.`);
} catch (error) {
  console.error('Database initialization failed:', describeDbError(error), error?.code ? `(${error.code})` : '');
  process.exitCode = 1;
} finally {
  await connection.end();
}
