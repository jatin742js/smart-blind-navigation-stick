import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireDevice } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { store } from '../models/store.js';
import { activateEmergency } from '../services/emergencyService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const coordinates = z.object({ latitude: z.coerce.number().min(-90).max(90), longitude: z.coerce.number().min(-180).max(180), accuracy: z.coerce.number().min(0).max(10000), speed: z.coerce.number().min(0).max(500).optional(), gpsStatus: z.enum(['available', 'unavailable', 'searching']), timestamp: z.string().datetime().optional() });

router.get('/status', requireAuth, (req, res) => {
  const device = store.deviceForUser(req.user.id);
  if (!device) return res.json({ device: null, sensors: null, registered: false });
  res.json({ device, sensors: store.latestSensor(device.id) });
});

// Device endpoints deliberately require device credentials instead of user JWTs.
router.post('/location', requireDevice, validate(coordinates), asyncHandler(async (req, res) => {
  const { location } = await store.mutate(['locations', 'devices'], () => {
    const location = store.addLocation(req.device, req.body);
    store.updateDevice(req.device, { battery: req.body.battery ?? req.device.battery, gpsStatus: req.body.gpsStatus, connected: true, internetStatus: 'connected' });
    return { location };
  });
  res.status(201).json({ accepted: true, location, stored: location.storedWithConsent });
}));

router.post('/sensor-data', requireDevice, validate(z.object({ frontCm: z.coerce.number().refine((value) => value === -1 || (value >= 0 && value <= 1000), 'frontCm must be -1 or a value between 0 and 1000').transform((value) => value === -1 ? null : value), obstacleDetected: z.boolean(), timestamp: z.string().datetime().optional(), battery: z.coerce.number().min(0).max(100).optional() })), asyncHandler(async (req, res) => {
  const { sensor } = await store.mutate(['sensorReadings', 'devices'], () => {
    const sensor = store.addSensor(req.device, req.body);
    store.updateDevice(req.device, { battery: req.body.battery ?? req.device.battery, connected: true, ultrasonicStatus: 'healthy' });
    return { sensor };
  });
  res.status(201).json({ accepted: true, sensor });
}));

router.post('/emergency', requireDevice, validate(coordinates.extend({ event: z.literal('EMERGENCY_BUTTON'), battery: z.coerce.number().min(0).max(100).optional() })), asyncHandler(async (req, res) => {
  const result = await store.mutate(['locations', 'devices', 'events', 'notifications', 'users'], async () => {
    const reported = store.addLocation(req.device, req.body, { forcePersist: true });
    store.updateDevice(req.device, { battery: req.body.battery ?? req.device.battery, connected: true, emergencyButton: 'active' });
    return activateEmergency(req.device, { location: reported, demo: false });
  });
  res.status(201).json({ ...result, notice: 'Notifications are queued; delivery must be confirmed by configured provider callbacks.' });
}));

router.post('/register', requireAuth, validate(z.object({ deviceId: z.string().regex(/^[A-Za-z0-9_-]{4,64}$/), name: z.string().min(2).max(80) })), asyncHandler(async (req, res) => {
  if (store.device(req.body.deviceId)) return res.status(409).json({ error: 'Device ID is already registered.' });
  const device = await store.mutate(['devices'], () => {
    if (store.device(req.body.deviceId)) {
      const error = new Error('Device ID is already registered.');
      error.code = 'device/already-registered';
      throw error;
    }
    const created = { id: req.body.deviceId, name: req.body.name, userId: req.user.id, secret: crypto.randomUUID(), connected: false, battery: null, gpsStatus: 'unavailable', internetStatus: 'unknown', emergencyButton: 'ready', ultrasonicStatus: 'unknown', buzzerStatus: 'unknown', lastCommunication: null };
    store.devices.push(created);
    return created;
  });
  // The one-time secret is intentionally returned only at registration. Store it securely on the device.
  res.status(201).json({ device: { ...device, secret: undefined }, deviceSecret: device.secret });
}));

export default router;
