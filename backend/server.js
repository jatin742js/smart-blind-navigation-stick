import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import authRouter from './routes/auth.js';
import contactsRouter from './routes/contacts.js';
import usersRouter from './routes/users.js';
import deviceRouter from './routes/device.js';
import emergencyRouter from './routes/emergency.js';
import dashboardRouter from './routes/dashboard.js';
import demoRouter from './routes/demo.js';
import { store } from './models/store.js';
import { getOrCreateDeviceApiKey } from './utils/deviceKey.js';

const app = express();
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(cors({ origin: env.corsOrigin.split(','), methods: ['GET', 'POST', 'PUT', 'DELETE'], allowedHeaders: ['Content-Type', 'Authorization', 'X-Device-ID', 'X-Device-Secret'] }));
app.use((req, res, next) => {
  const startedAt = Date.now();
  let responseFinished = false;
  const requestDetails = `${req.method} ${req.originalUrl} content-type=${req.get('content-type') || 'none'} content-length=${req.get('content-length') || 'unknown'}`;

  console.info(`[request:start] ${requestDetails}`);
  req.on('aborted', () => console.warn(`[request:aborted] ${requestDetails} after=${Date.now() - startedAt}ms`));
  res.on('finish', () => {
    responseFinished = true;
    console.info(`[request:finish] ${requestDetails} status=${res.statusCode} duration=${Date.now() - startedAt}ms`);
  });
  res.on('close', () => {
    if (!responseFinished) console.warn(`[request:closed] ${requestDetails} before response duration=${Date.now() - startedAt}ms`);
  });
  next();
});
app.use(express.json({ limit: '32kb' }));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 15, standardHeaders: 'draft-7', legacyHeaders: false }), authRouter);
app.get('/api/health', (_, res) => res.status(store.isReady() ? 200 : 503).json({ ok: store.isReady(), service: 'guidepath-api', time: new Date().toISOString(), firestore: store.status() }));
app.use('/api', (req, res, next) => {
  if (store.isReady()) return next();
  return res.status(503).json({ error: 'Firestore is unavailable. The API will not accept requests until initial state hydration succeeds.', firestore: store.status() });
});
app.use('/api/contacts', contactsRouter);
app.use('/api/users', usersRouter);
app.use('/api/device', deviceRouter);
app.use('/api/emergency', emergencyRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/demo', demoRouter);
app.use((_, res) => res.status(404).json({ error: 'Route not found.' }));
app.use((err, req, res, next) => {
  if (err.code?.startsWith('firestore/')) {
    console.error(`[request:persistence-error] ${req.method} ${req.originalUrl}: ${err.code} ${err.message}`);
    return res.status(503).json({ error: 'Could not save data to Firestore. No successful change was returned; review the server Firestore logs and retry.' });
  }
  if (err.code === 'device/already-registered') return res.status(409).json({ error: err.message });
  if (err.type === 'request.aborted' || err.code === 'ECONNABORTED') {
    console.warn(`[request:error] aborted ${req.method} ${req.originalUrl} received=${err.received ?? 0} expected=${err.length ?? 'unknown'}`);
    if (res.headersSent || req.destroyed || res.destroyed) return;
    return res.status(400).json({ error: 'Request body was interrupted before it was fully received.' });
  }
  if (err.type === 'entity.too.large' || err.status === 413) {
    console.warn(`[request:error] body too large ${req.method} ${req.originalUrl} limit=32kb`);
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  if (err.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    console.warn(`[request:error] invalid JSON ${req.method} ${req.originalUrl}`);
    return res.status(400).json({ error: 'Invalid JSON body. Put quotes around string values and remove trailing commas.' });
  }
  console.error(`[request:error] ${req.method} ${req.originalUrl}`, err);
  if (res.headersSent) return next(err);
  return res.status(500).json({ error: 'Unexpected server error.' });
});

await store.hydrate();

getOrCreateDeviceApiKey();
console.log('Device API Key loaded successfully.');

const server = app.listen(env.port, () => console.log(`GuidePath API listening on port ${env.port}${store.isReady() ? ' (Firestore ready)' : ' (Firestore unavailable; API requests are blocked)'}`));
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${env.port} is already in use. Stop the existing backend process before starting another one.`);
    process.exitCode = 1;
    return;
  }
  throw error;
});
