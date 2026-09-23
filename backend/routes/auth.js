import { Router } from 'express';
import { z } from 'zod';
import { store } from '../models/store.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { firebaseAuth } from '../config/firebase.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const firebasePayload = z.object({ idToken: z.string().min(20), name: z.string().trim().max(80).optional(), phone: z.string().trim().max(30).optional() });

router.post('/firebase', validate(firebasePayload), asyncHandler(async (req, res) => {
  if (!firebaseAuth) return res.status(503).json({ error: 'Firebase Authentication is not configured on the server.' });
  try {
    const decoded = await firebaseAuth.verifyIdToken(req.body.idToken);
    const user = await store.mutate(['users'], () => {
      let item = store.users.find((candidate) => candidate.firebaseUid === decoded.uid || (decoded.email && candidate.email?.toLowerCase() === decoded.email.toLowerCase()));
      if (!item) {
        item = {
          id: `usr_${crypto.randomUUID().slice(0, 12)}`,
          firebaseUid: decoded.uid,
          role: 'user',
          name: String(req.body.name || decoded.name || decoded.email?.split('@')[0] || 'GuidePath user').trim(),
          email: decoded.email || null,
          phone: String(req.body.phone || decoded.phone_number || ''),
          passwordHash: null,
          fcmTokens: [],
          createdAt: new Date().toISOString()
        };
        store.users.push(item);
      } else {
        item.firebaseUid = decoded.uid;
        item.email = decoded.email || item.email || null;
        if (req.body.name) item.name = req.body.name;
        if (req.body.phone) item.phone = req.body.phone;
        item.updatedAt = new Date().toISOString();
      }
      return item;
    });
    res.json({ user: store.publicUser(user) });
  } catch (error) {
    console.error(`Firebase token verification failed: ${error.code || error.message}`);
    if (error.code?.startsWith('firestore/')) throw error;
    return res.status(401).json({ error: 'Invalid or expired Firebase Authentication token.' });
  }
}));

router.post('/register', (_, res) => res.status(410).json({ error: 'Use Firebase Authentication to create an account.' }));
router.post('/login', (_, res) => res.status(410).json({ error: 'Use Firebase Authentication to sign in.' }));

router.post('/forgot-password', validate(z.object({ email: z.string().email() })), (req, res) => {
  // Always generic: do not disclose whether an account exists.
  res.status(202).json({ message: 'If an account exists, password-reset instructions will be sent.' });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: store.profile(req.user.id) }));
export default router;
