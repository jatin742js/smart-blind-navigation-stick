import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { env } from './env.js';

let firebaseAuth = null;
let firebaseMessaging = null;
let firestore = null;
let firebaseInitializationError = null;
let firebaseProjectId = null;

const configurationError = (message, code = 'firebase/configuration-error') => {
  const error = new Error(message);
  error.code = code;
  return error;
};

function serviceAccountFromEnvironment() {
  let rawCredentials;
  if (env.firebaseServiceAccountJson?.trim()) {
    try {
      rawCredentials = JSON.parse(env.firebaseServiceAccountJson.trim());
    } catch (error) {
      throw configurationError(`FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON: ${error.message}`, 'firebase/invalid-service-account-json');
    }
  } else if (env.firebaseProjectId && env.firebaseClientEmail && env.firebasePrivateKey) {
    rawCredentials = {
      projectId: env.firebaseProjectId,
      clientEmail: env.firebaseClientEmail,
      privateKey: env.firebasePrivateKey
    };
  } else {
    throw configurationError('Firebase Admin credentials are incomplete. Configure FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY.', 'firebase/missing-credentials');
  }

  const credentials = {
    projectId: rawCredentials.projectId || rawCredentials.project_id,
    clientEmail: rawCredentials.clientEmail || rawCredentials.client_email,
    privateKey: rawCredentials.privateKey || rawCredentials.private_key
  };
  if (!credentials.projectId || !credentials.clientEmail || !credentials.privateKey) {
    throw configurationError('Firebase service-account credentials must include project ID, client email, and private key.', 'firebase/incomplete-service-account');
  }
  credentials.privateKey = credentials.privateKey.replace(/\\n/g, '\n').trim();

  if (env.firebaseProjectId && credentials.projectId !== env.firebaseProjectId) {
    throw configurationError(`FIREBASE_PROJECT_ID (${env.firebaseProjectId}) does not match the service-account project (${credentials.projectId}).`, 'firebase/project-mismatch');
  }
  return credentials;
}

try {
  const credentials = serviceAccountFromEnvironment();
  firebaseProjectId = credentials.projectId;
  const existingApp = getApps()[0];
  const app = existingApp || initializeApp({ credential: cert(credentials), projectId: credentials.projectId });
  firebaseAuth = getAuth(app);
  firebaseMessaging = getMessaging(app);
  firestore = getFirestore(app);
  console.info(`[Firebase] Admin initialized for project ${firebaseProjectId}.`);
} catch (error) {
  firebaseInitializationError = error;
  console.error(`[Firebase] Admin initialization failed: ${error.code || 'unknown'} ${error.message}`);
}

export { firebaseAuth, firebaseMessaging, firestore, firebaseInitializationError, firebaseProjectId };
