import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { store } from '../models/store.js';

const router = Router();
router.use(requireAuth);
router.get('/overview', (req, res) => {
  const device = store.deviceForUser(req.user.id);
  const events = store.eventsFor(req.user.id);
  res.json({
    user: store.profile(req.user.id),
    device,
    sensors: device ? store.latestSensor(device.id) : null,
    location: store.latestLocation(req.user.id),
    locationSharing: store.getSettings(req.user.id).liveSharing,
    contacts: store.contactsFor(req.user.id),
    activeEmergency: events.find((e) => e.status === 'active') || null,
    recentEvents: events.slice(0, 5),
    notifications: store.notificationsFor(req.user.id).slice(0, 8)
  });
});
router.get('/locations', (req, res) => res.json({ locations: store.locationHistory(req.user.id) }));
router.get('/notifications', (req, res) => res.json({ notifications: store.notificationsFor(req.user.id) }));
export default router;
