import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { requireDevice } from '../middleware/deviceAuth.js';
import { validate } from '../middleware/validate.js';
import { store } from '../models/store.js';
import { activateEmergency } from '../services/emergencyService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const deviceSosPayload = z.object({
  deviceId: z.string().min(1).max(64),
  type: z.literal('SOS'),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  gpsAvailable: z.boolean()
});

router.post('/', requireDevice, validate(deviceSosPayload), asyncHandler(async (req, res) => {
  const result = await store.mutate(['locations', 'devices', 'events', 'notifications', 'users'], async () => {
    const location = store.addLocation(req.device, {
      latitude: req.body.latitude,
      longitude: req.body.longitude,
      accuracy: 0,
      gpsStatus: req.body.gpsAvailable ? 'available' : 'unavailable',
      timestamp: new Date().toISOString()
    }, { forcePersist: true });
    store.updateDevice(req.device, {
      connected: true,
      internetStatus: 'connected',
      gpsStatus: location.gpsStatus,
      emergencyButton: 'active'
    });
    return activateEmergency(req.device, { location, demo: false });
  });
  res.status(201).json({ ...result, notice: 'SOS notifications are queued; delivery must be confirmed by configured provider callbacks.' });
}));

router.use(requireAuth);
router.get('/history', (req, res) => res.json({ events: store.eventsFor(req.user.id) }));
router.get('/:id', (req, res) => {
  const event = store.event(req.params.id, req.user.id);
  if (!event) return res.status(404).json({ error: 'Emergency event not found.' });
  const location = event.locationId ? store.locations.find((item) => item.id === event.locationId) : null;
  const notifications = store.notifications.filter((item) => item.eventId === event.id);
  res.json({ event, location, notifications });
});
router.post('/:id/cancel', asyncHandler(async (req, res) => {
  if (!store.event(req.params.id, req.user.id)) return res.status(409).json({ error: 'This alert cannot be cancelled.' });
  const event = await store.mutate(['events'], () => store.cancelEvent(req.params.id, req.user.id));
  if (!event) return res.status(409).json({ error: 'This alert cannot be cancelled.' });
  res.json({ event, message: 'Alert marked cancelled. Already-submitted notifications cannot be recalled.' });
}));
router.post('/simulate', asyncHandler(async (req, res) => {
  const device = store.deviceForUser(req.user.id);
  if (!device) return res.status(400).json({ error: 'Register a device before simulating.' });
  const result = await store.mutate(['events', 'notifications', 'users'], () => activateEmergency(device, { demo: true }));
  res.status(201).json({ ...result, notice: 'Demo only — no messages have been delivered.' });
}));

export default router;
