importScripts('https://www.gstatic.com/firebasejs/12.19.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyAuUyYt-wtTTApwCTqFDbPE63pHzQm46TU',
  authDomain: 'smart-blind-navigation-s-6676a.firebaseapp.com',
  projectId: 'smart-blind-navigation-s-6676a',
  storageBucket: 'smart-blind-navigation-s-6676a.firebasestorage.app',
  messagingSenderId: '188484536069',
  appId: '1:188484536069:web:4af4cb4d5c0ef563b7996c'
});

const messaging = firebase.messaging();
messaging.onBackgroundMessage((payload) => {
  self.registration.showNotification(payload.notification?.title || 'SOS Emergency Alert', {
    body: payload.notification?.body || 'SOS button has been pressed. Immediate attention required.',
    data: payload.data || {}
  });
});