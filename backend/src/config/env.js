import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '../../.env');

// Load backend/.env regardless of current working directory without overriding
// environment variables already provided by Docker Compose or the host shell.
dotenv.config({ path: envPath, override: false });
