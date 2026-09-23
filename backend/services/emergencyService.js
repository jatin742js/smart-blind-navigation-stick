import { store } from '../models/store.js';
import { queueEmergencyNotifications } from './notificationService.js';

export async function activateEmergency(device, { location, demo = false } = {}) {
  const latest = location || store.latestLocation(device.userId);
  const event = store.createEvent({ userId: device.userId, deviceId: device.id, type: 'EMERGENCY_BUTTON', locationId: latest?.id ?? null, demo });
  const contacts = store.contactsFor(device.userId);
  const notifications = await queueEmergencyNotifications(event, store.user(device.userId), contacts, latest, { demo });
  return { event, notifications, location: latest };
}
