import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { store } from '../models/store.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(requireAuth);
router.post('/gps', asyncHandler(async (req, res) => {
  const device = store.deviceForUser(req.user.id);
  const current = store.latestLocation(req.user.id);
  if (!device || !current) return res.status(400).json({ error: 'Demo device/location not available.' });
  const { location } = await store.mutate(['locations', 'devices'], () => {
    const location = store.addLocation(device, { ...current, latitude: Number((current.latitude + 0.0007).toFixed(6)), longitude: Number((current.longitude - 0.0005).toFixed(6)), accuracy: 6.2, speed: 1.2, timestamp: new Date().toISOString(), gpsStatus: 'available' });
    store.updateDevice(device, { connected: true, gpsStatus: 'available', internetStatus: 'connected' });
    return { location };
  });
  res.json({ location, notice: 'Demo GPS update created.' });
}));
router.post('/obstacle', asyncHandler(async (req, res) => {
  const device = store.deviceForUser(req.user.id);
  if (!device) return res.status(400).json({ error: 'Demo device is not available.' });
  const sensor = await store.mutate(['sensorReadings'], () => store.addSensor(device, { frontCm: 42, obstacleDetected: true, timestamp: new Date().toISOString() }));
  res.json({ sensor, notice: 'Demo obstacle reading created.' });
}));
router.post('/low-battery', asyncHandler(async (req, res) => {
  const device = store.deviceForUser(req.user.id);
  if (!device) return res.status(400).json({ error: 'Demo device is not available.' });
  const updatedDevice = await store.mutate(['devices'], () => store.updateDevice(device, { battery: 14 }));
  res.json({ device: updatedDevice, notice: 'Demo battery level changed.' });
}));
router.post('/disconnect', asyncHandler(async (req, res) => {
  const device = store.deviceForUser(req.user.id);
  if (!device) return res.status(400).json({ error: 'Demo device is not available.' });
  const updatedDevice = await store.mutate(['devices'], () => store.updateDevice(device, { connected: false, internetStatus: 'disconnected' }));
  res.json({ device: updatedDevice, notice: 'Demo device disconnected.' });
}));
export default router;
