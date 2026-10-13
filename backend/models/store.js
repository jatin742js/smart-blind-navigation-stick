import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { firebaseInitializationError, firestore } from '../config/firebase.js';

const now = () => new Date().toISOString();
const STATE_KEYS = ['users', 'contacts', 'devices', 'locations', 'sensorReadings', 'events', 'notifications', 'settings'];
const ARRAY_STATE_KEYS = new Set(STATE_KEYS.filter((key) => key !== 'settings'));
const OPTIONAL_STATE_KEYS = new Set(['settings']);
const demoLocation = { latitude: 30.3165, longitude: 78.0322, accuracy: 8.5, speed: 0.8, gpsStatus: 'available', timestamp: '2026-09-17T09:42:00.000Z' };

const clone = (value) => structuredClone(value);

// Firestore does not accept undefined values. Converting them to null preserves a
// field's presence while allowing a state document to be written atomically.
function firestoreValue(value) {
  if (value === undefined) return null;
  if (Array.isArray(value)) return value.map(firestoreValue);
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, firestoreValue(item)]));
  }
  return value;
}

function stateValueIsValid(key, value) {
  return ARRAY_STATE_KEYS.has(key) ? Array.isArray(value) : Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Firestore-backed repository. The arrays/objects are a cache, populated only
 * after startup hydration. Every mutation is serialized with its Firestore write.
 */
class DemoStore {
  constructor() {
    this.users = [{ id: 'usr_demo_maya', name: 'Maya Sharma', email: 'maya@example.demo', phone: '+91 98765 43210', role: 'user', passwordHash: bcrypt.hashSync('DemoPass!2026', 10), bloodGroup: 'B+', address: 'Dehradun, Uttarakhand', medicalInfo: 'Optional: carries an inhaler', profilePhoto: null, fcmTokens: [], createdAt: now() }];
    this.contacts = [
      { id: 'con_001', userId: 'usr_demo_maya', name: 'Anita Sharma', relationship: 'Mother', phone: '+91 98765 43211', email: 'anita@example.demo', preference: 'push', priority: 1, selected: true, createdAt: now() },
      { id: 'con_002', userId: 'usr_demo_maya', name: 'Rohan Sharma', relationship: 'Brother', phone: '+91 98765 43212', email: 'rohan@example.demo', preference: 'push', priority: 2, selected: true, createdAt: now() },
      { id: 'con_003', userId: 'usr_demo_maya', name: 'Dr. Meera Kapoor', relationship: 'Caregiver', phone: '+91 98765 43213', email: 'meera@example.demo', preference: 'push', priority: 3, selected: false, createdAt: now() }
    ];
    this.devices = [{ id: 'STICK_001', userId: 'usr_demo_maya', name: 'Mayaâ€™s GuideStick', secret: env.deviceApiKey, connected: true, battery: 82, gpsStatus: 'available', internetStatus: 'connected', emergencyButton: 'ready', ultrasonicStatus: 'healthy', buzzerStatus: 'ready', lastCommunication: '2026-09-17T09:42:00.000Z' }];
    this.locations = [{ id: 'loc_001', userId: 'usr_demo_maya', deviceId: 'STICK_001', ...demoLocation, storedWithConsent: true }];
    this.sensorReadings = [{ id: 'sen_001', deviceId: 'STICK_001', frontCm: 85, obstacleDetected: true, timestamp: '2026-09-17T09:42:00.000Z' }];
    this.events = [];
    this.notifications = [];
    this.settings = { usr_demo_maya: { liveSharing: true, cancellationSeconds: 20, trackingInterval: 30, notificationPreference: 'push', highContrast: false } };
    this.firestore = firestore;
    this.hydrated = false;
    this.lastPersistenceError = firebaseInitializationError || null;
    this.writeQueue = Promise.resolve();
  }

  isReady() {
    return Boolean(this.firestore && this.hydrated);
  }

  status() {
    return {
      configured: Boolean(this.firestore),
      hydrated: this.hydrated,
      collection: env.firebaseCollection,
      error: this.lastPersistenceError ? {
        code: this.lastPersistenceError.code || 'unknown',
        message: this.lastPersistenceError.message
      } : null
    };
  }

  unavailableError(operation) {
    const error = new Error(`Firestore is not ready; cannot ${operation}. Check the server Firestore logs and retry after hydration succeeds.`);
    error.code = 'firestore/not-ready';
    return error;
  }

  ensureReady(operation) {
    if (!this.isReady()) throw this.unavailableError(operation);
  }

  normalizeKeys(keys) {
    const normalized = [...new Set(keys)];
    for (const key of normalized) {
      if (!STATE_KEYS.includes(key)) throw new Error(`Unknown Firestore state document: ${key}`);
    }
    return normalized;
  }

  async hydrate() {
    this.hydrated = false;
    if (!this.firestore) {
      const error = firebaseInitializationError || this.unavailableError('hydrate the store');
      this.lastPersistenceError = error;
      this.logFirestoreError('hydrate', error);
      console.error('[Firestore] Store is unavailable. API state-changing requests will return 503 until Firestore is configured and hydration succeeds.');
      return false;
    }

    const collection = this.firestore.collection(env.firebaseCollection);
    console.info(`[Firestore] Connected to collection ${env.firebaseCollection}.`);
    console.info('[Firestore] Hydrating store...');
    try {
      const snapshot = await collection.get();
      const loaded = new Set();
      const repair = new Set();
      for (const document of snapshot.docs) {
        if (!STATE_KEYS.includes(document.id)) continue;
        const data = document.data() || {};
        const value = data.value;
        if (value === undefined) {
          if (!OPTIONAL_STATE_KEYS.has(document.id)) {
            throw new Error(`Document ${document.id} has no value field.`);
          }
          loaded.add(document.id);
          repair.add(document.id);
          console.warn(`[Firestore] Document ${document.id} is missing field "value"; retaining application settings defaults and scheduling a schema repair.`);
          continue;
        }
        if (!stateValueIsValid(document.id, value)) {
          if (!OPTIONAL_STATE_KEYS.has(document.id)) {
            throw new Error(`Document ${document.id} has an invalid state shape.`);
          }
          loaded.add(document.id);
          repair.add(document.id);
          console.warn(`[Firestore] Document ${document.id} has an invalid "value" state shape; retaining application settings defaults and scheduling a schema repair.`);
          continue;
        }
        this[document.id] = value;
        loaded.add(document.id);
        console.info(`[Firestore] Loaded ${document.id}.`);
      }
      const missing = STATE_KEYS.filter((key) => !loaded.has(key));
      const documentsToWrite = [...new Set([...missing, ...repair])];
      if (documentsToWrite.length > 0) {
        if (missing.length > 0) {
          console.info(`[Firestore] Initializing missing state documents: ${missing.join(', ')}.`);
        }
        if (repair.size > 0) {
          console.info(`[Firestore] Repairing optional state documents: ${[...repair].join(', ')}.`);
        }
        await this.writeState(this.snapshot(documentsToWrite));
      }
      this.lastPersistenceError = null;
      this.hydrated = true;
      console.info('[Firestore] Hydration complete.');
      return true;
    } catch (error) {
      this.lastPersistenceError = error;
      this.logFirestoreError('hydrate', error);
      console.error('[Firestore] Store is unavailable. API state-changing requests will return 503 until Firestore is configured and hydration succeeds.');
      return false;
    }
  }

  snapshot(keys) {
    return Object.fromEntries(keys.map((key) => [key, clone(this[key])]));
  }

  /** Persist selected documents without touching unrelated application state. */
  async persist(keys = STATE_KEYS) {
    const stateKeys = this.normalizeKeys(keys);
    this.ensureReady(`save ${stateKeys.join(', ')}`);
    const state = this.snapshot(stateKeys);
    const write = this.writeQueue.then(() => this.writeState(state));
    this.writeQueue = write.catch(() => {});
    return write;
  }

  /**
   * Serialize a cache mutation and its Firestore commit. If the commit fails,
   * restore this process's cache so a failed request cannot look successful later.
   */
  async mutate(keys, operation) {
    const stateKeys = this.normalizeKeys(keys);
    this.ensureReady(`save ${stateKeys.join(', ')}`);
    let result;
    const write = this.writeQueue.then(async () => {
      const before = this.snapshot(stateKeys);
      try {
        result = await operation();
        await this.writeState(this.snapshot(stateKeys));
        return result;
      } catch (error) {
        for (const key of stateKeys) this[key] = before[key];
        throw error;
      }
    });
    this.writeQueue = write.catch(() => {});
    return write;
  }

  async writeState(state) {
    if (!this.firestore) throw this.unavailableError('write application state');
    const entries = Object.entries(state);
    const collection = this.firestore.collection(env.firebaseCollection);
    const batch = this.firestore.batch();
    const updatedAt = now();
    for (const [key, value] of entries) {
      console.info(`[Firestore] Saving ${key}...`);
      batch.set(collection.doc(key), { value: firestoreValue(value), updatedAt }, { merge: false });
    }
    try {
      await batch.commit();
      for (const [key] of entries) console.info(`[Firestore] ${key} saved successfully.`);
      this.lastPersistenceError = null;
    } catch (error) {
      this.lastPersistenceError = error;
      this.logFirestoreError('save', error, entries.map(([key]) => key));
      throw error;
    }
  }

  logFirestoreError(operation, error, keys = []) {
    const scope = keys.length ? ` ${keys.join(', ')}` : '';
    console.error(`[Firestore] Failed to ${operation}${scope}: ${error.code || 'unknown'} ${error.message}`);
  }

  id(prefix) { return `${prefix}_${crypto.randomUUID().replaceAll('-', '').slice(0, 10)}`; }
  publicUser(user) { const { passwordHash, ...safe } = user; return safe; }
  userByEmail(email) { return this.users.find((u) => u.email?.toLowerCase() === email.toLowerCase()); }
  user(id) { return this.users.find((u) => u.id === id); }
  profile(id) { return this.publicUser(this.user(id)); }
  updateProfile(id, data) { Object.assign(this.user(id), data, { updatedAt: now() }); return this.profile(id); }
  addFcmToken(userId, token) { const user = this.user(userId); user.fcmTokens = [...new Set([...(user.fcmTokens || []), token])]; return this.profile(userId); }
  removeFcmToken(userId, token) { const user = this.user(userId); user.fcmTokens = (user.fcmTokens || []).filter((item) => item !== token); return this.profile(userId); }
  contactsFor(userId) { return this.contacts.filter((c) => c.userId === userId).sort((a, b) => a.priority - b.priority); }
  addContact(userId, data) { const contact = { id: this.id('con'), userId, ...data, selected: data.selected ?? true, createdAt: now() }; this.contacts.push(contact); return contact; }
  contact(id, userId) { return this.contacts.find((c) => c.id === id && c.userId === userId); }
  updateContact(id, userId, data) { const item = this.contact(id, userId); if (item) Object.assign(item, data, { updatedAt: now() }); return item; }
  deleteContact(id, userId) { const ix = this.contacts.findIndex((c) => c.id === id && c.userId === userId); return ix >= 0 && this.contacts.splice(ix, 1)[0]; }
  device(id) { return this.devices.find((d) => d.id === id); }
  deviceForUser(userId) { return this.devices.find((d) => d.userId === userId); }
  latestLocation(userId) { return this.locations.filter((l) => l.userId === userId).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))[0] || null; }
  locationHistory(userId) { return this.locations.filter((l) => l.userId === userId && l.storedWithConsent).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)); }
  addLocation(device, data, { forcePersist = false } = {}) {
    // An emergency needs an auditable location snapshot even if continuous
    // tracking consent is off. Such snapshots stay out of normal history.
    const location = { id: this.id('loc'), userId: device.userId, deviceId: device.id, ...data, storedWithConsent: Boolean(this.settings[device.userId]?.liveSharing), purpose: forcePersist ? 'emergency' : 'tracking' };
    if (location.storedWithConsent || forcePersist) this.locations.push(location);
    return location;
  }
  latestSensor(deviceId) { return this.sensorReadings.filter((s) => s.deviceId === deviceId).at(-1) || null; }
  addSensor(device, data) { const record = { id: this.id('sen'), deviceId: device.id, ...data, timestamp: data.timestamp || now() }; this.sensorReadings.push(record); return record; }
  updateDevice(device, data) { Object.assign(device, data, { lastCommunication: now() }); return device; }
  createEvent({ userId, deviceId, type, locationId, demo = false }) { const event = { id: this.id('evt'), userId, deviceId, type, locationId, status: 'active', createdAt: now(), demo }; this.events.unshift(event); return event; }
  eventsFor(userId) { return this.events.filter((e) => e.userId === userId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)); }
  event(id, userId) { return this.events.find((e) => e.id === id && e.userId === userId); }
  cancelEvent(id, userId) { const event = this.event(id, userId); if (event && event.status === 'active') Object.assign(event, { status: 'cancelled', cancelledAt: now() }); return event; }
  addNotification(data) { const item = { id: this.id('ntf'), ...data, createdAt: now() }; this.notifications.unshift(item); return item; }
  notificationsFor(userId) { const eventIds = new Set(this.eventsFor(userId).map((e) => e.id)); return this.notifications.filter((n) => eventIds.has(n.eventId)); }
  getSettings(userId) { return this.settings[userId] || { liveSharing: false, cancellationSeconds: 20, trackingInterval: 60, notificationPreference: 'push' }; }
  updateSettings(userId, data) { this.settings[userId] = { ...this.getSettings(userId), ...data, updatedAt: now() }; return this.settings[userId]; }
}

export const store = new DemoStore();
