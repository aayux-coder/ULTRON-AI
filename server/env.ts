import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Explicitly load the project root .env file before any API client is initialized
dotenv.config({ path: path.resolve(__dirname, '../.env') });
