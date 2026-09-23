import dotenv from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../.env') });

const normalizePrivateKey = (value) => value
  ?.trim()
  .replace(/^['"]/, '')
  .replace(/['"],?$/, '')
  .replace(/\\n/g, '\n')
  .trim();

const normalizeEnvValue = (value) => value
  ?.trim()
  .replace(/^['"]/, '')
  .replace(/['"],?$/, '')
  .trim();

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'development-only-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  deviceApiKey: process.env.DEVICE_API_KEY || 'demo-device-secret',
  cancellationSeconds: Number(process.env.EMERGENCY_CANCELLATION_SECONDS || 20),
  firebaseProjectId: normalizeEnvValue(process.env.FIREBASE_PROJECT_ID),
  firebaseClientEmail: normalizeEnvValue(process.env.FIREBASE_CLIENT_EMAIL),
  firebasePrivateKey: normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY),
  firebaseServiceAccountJson: process.env.FIREBASE_SERVICE_ACCOUNT_JSON,
  firebaseCollection: process.env.FIREBASE_COLLECTION || 'guidepathState'
};

