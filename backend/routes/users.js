import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { store } from '../models/store.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(requireAuth);
router.get('/profile', (req, res) => res.json({ user: store.profile(req.user.id) }));
router.put('/profile', validate(z.object({ name: z.string().trim().min(2).max(80).optional(), phone: z.string().trim().min(6).max(30).optional(), bloodGroup: z.string().max(8).optional(), address: z.string().max(240).optional(), medicalInfo: z.string().max(500).optional() })), asyncHandler(async (req, res) => {
  const user = await store.mutate(['users'], () => store.updateProfile(req.user.id, req.body));
  res.json({ user });
}));
router.get('/settings', (req, res) => res.json({ settings: store.getSettings(req.user.id) }));
router.put('/settings', validate(z.object({ liveSharing: z.boolean().optional(), cancellationSeconds: z.coerce.number().int().min(5).max(120).optional(), trackingInterval: z.coerce.number().int().min(10).max(3600).optional(), notificationPreference: z.literal('push').optional(), highContrast: z.boolean().optional() })), asyncHandler(async (req, res) => {
  const settings = await store.mutate(['settings'], () => store.updateSettings(req.user.id, req.body));
  res.json({ settings });
}));
router.post('/push-token', validate(z.object({ token: z.string().min(20).max(4096) })), asyncHandler(async (req, res) => {
  const user = await store.mutate(['users'], () => store.addFcmToken(req.user.id, req.body.token));
  res.json({ user });
}));
router.delete('/push-token', validate(z.object({ token: z.string().min(20).max(4096) })), asyncHandler(async (req, res) => {
  const user = await store.mutate(['users'], () => store.removeFcmToken(req.user.id, req.body.token));
  res.json({ user });
}));
export default router;
