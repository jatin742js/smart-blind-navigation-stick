import { store } from '../models/store.js';
import { firebaseMessaging } from '../config/firebase.js';

function mapLink(location) {
  return location ? `https://www.google.com/maps?q=${location.latitude},${location.longitude}` : null;
}

export async function queueEmergencyNotifications(event, user, contacts, location, { demo = false } = {}) {
  const selected = contacts.filter((contact) => contact.selected);
  const tokens = user?.fcmTokens || [];
  const payload = {
    userName: user?.name || 'GuidePath user',
    emergencyType: event.type,
    time: event.createdAt,
    location: location ? mapLink(location) : null,
    coordinates: location ? { latitude: location.latitude, longitude: location.longitude } : null
  };
  const notification = store.addNotification({ eventId: event.id, userId: event.userId, contactId: selected[0]?.id || null, channel: 'push', status: demo ? 'simulated' : 'pending', demo, payload });
  if (demo) return [notification];
  if (!firebaseMessaging) {
    console.error('FCM ERROR CODE: firebase-admin-not-initialized');
    console.error('FCM ERROR MESSAGE: Firebase Admin Messaging is unavailable.');
    notification.status = 'failed';
    notification.error = 'Firebase Admin Messaging is not configured on the backend.';
    return [notification];
  }
  if (tokens.length === 0) {
    console.warn('FCM: no browser registration token found');
    notification.status = 'failed';
    notification.error = 'No FCM browser token is registered for this user.';
    return [notification];
  }
  console.info(`FCM: token found count=${tokens.length}`);
  const results = await Promise.all(tokens.map(async (token) => {
    try {
      console.info('FCM: sending notification');
      await firebaseMessaging.send({ token, notification: { title: 'SOS Emergency Alert', body: `SOS button has been pressed.${location ? ' Location is available.' : ''}` }, data: { eventId: event.id, location: payload.location || '' } });
      console.info('FCM: notification sent successfully');
      return { token, sent: true };
    } catch (error) {
      console.error(`FCM ERROR CODE: ${error.code || error.name || 'unknown'}`);
      console.error(`FCM ERROR MESSAGE: ${error.message || 'Firebase Messaging rejected the notification.'}`);
      const invalidToken = error.code === 'messaging/registration-token-not-registered'
        || error.code === 'messaging/invalid-registration-token';
      return { token, sent: false, invalidToken };
    }
  }));
  const invalidTokens = new Set(results.filter((result) => result.invalidToken).map((result) => result.token));
  if (invalidTokens.size > 0) {
    user.fcmTokens = tokens.filter((token) => !invalidTokens.has(token));
    console.warn(`FCM: removed invalid browser tokens count=${invalidTokens.size}`);
  }
  notification.status = results.some((result) => result.sent) ? 'sent' : 'failed';
  if (notification.status === 'failed') notification.error = 'Push provider request failed.';
  return [notification];
}
