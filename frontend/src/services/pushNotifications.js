import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { app } from '../firebase/firebaseConfig.js';
import { request } from './api.js';

export async function registerPushNotifications(token, onNotification) {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) return () => {};
  if (!(await isSupported())) throw new Error('This browser does not support Firebase Cloud Messaging.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return () => {};
  const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
  const messaging = getMessaging(app);
  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY || undefined;
  const pushToken = await getToken(messaging, { ...(vapidKey ? { vapidKey } : {}), serviceWorkerRegistration: registration });
  if (!pushToken) throw new Error('Firebase did not return a browser registration token.');
  console.info('FCM: browser token generated');
  await request('/users/push-token', { token, method: 'POST', body: { token: pushToken } });
  console.info('FCM: browser token registered');
  return onMessage(messaging, (payload) => onNotification({
    title: payload.notification?.title || 'SOS Emergency Alert',
    body: payload.notification?.body || 'SOS button has been pressed. Immediate attention required.'
  }));
}