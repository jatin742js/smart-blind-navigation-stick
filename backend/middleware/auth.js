import { store } from '../models/store.js';
import { firebaseAuth } from '../config/firebase.js';

export async function requireAuth(req, res, next) {
  const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Firebase ID token required.' });
  if (!firebaseAuth) return res.status(503).json({ error: 'Firebase Authentication is not configured on the server.' });
  try {
    const payload = await firebaseAuth.verifyIdToken(token);
    let user = store.users.find((item) => item.firebaseUid === payload.uid || item.email?.toLowerCase() === payload.email?.toLowerCase());
    if (!user) {
      user = await store.mutate(['users'], () => {
        const existing = store.users.find((item) => item.firebaseUid === payload.uid || (payload.email && item.email?.toLowerCase() === payload.email.toLowerCase()));
        if (existing) return existing;
        const created = { id: `usr_${crypto.randomUUID().slice(0, 12)}`, firebaseUid: payload.uid, role: 'user', name: String(payload.name || payload.email?.split('@')[0] || 'GuidePath user').trim(), email: payload.email || null, phone: payload.phone_number || '', passwordHash: null, fcmTokens: [], createdAt: new Date().toISOString() };
        store.users.push(created);
        return created;
      });
    }
    req.user = user;
    next();
  } catch (error) {
    if (error.code?.startsWith('firestore/')) return next(error);
    console.error(`Firebase auth verification failed: ${error.code || error.name}`);
    return res.status(401).json({ error: 'Invalid or expired Firebase Authentication token.' });
  }
}

export function allowRoles(...roles) {
  return (req, res, next) => roles.includes(req.user.role)
    ? next()
    : res.status(403).json({ error: 'You are not authorized to access this resource.' });
}

export function requireDevice(req, res, next) {
  const deviceId = req.get('X-Device-ID') || req.get('DEVICE_ID') || req.body?.deviceId;
  const deviceSecret = req.get('X-Device-Secret') || req.get('DEVICE_API_KEY') || req.body?.deviceSecret;

  if (!deviceId) return res.status(401).json({ error: 'Device ID missing.' });
  if (!deviceSecret) return res.status(401).json({ error: 'Device secret missing.' });
  const device = store.device(deviceId);
  if (!device) return res.status(401).json({ error: 'Device is not registered.' });
  if (deviceSecret !== device.secret) return res.status(401).json({ error: 'Invalid device credentials.' });
  req.device = device;
  next();
}
