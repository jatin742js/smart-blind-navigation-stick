# GuidePath — Smart Blind Navigation Stick Safety System

GuidePath is a full-stack reference implementation for a connected navigation stick. It pairs an accessible, mobile-first React dashboard with a JWT-protected Express API that can accept authenticated ESP32 device telemetry, locations, sensor readings, and emergency-button events.

> **Demo safety note:** the seeded dashboard data and all simulated actions are clearly labelled **Demo**. Demo notifications are recorded as `simulated` and are never represented as delivered. Production notification providers must be configured before real deployment.

## Run locally

1. Copy `.env.example` to `backend/.env`; use an unpredictable `JWT_SECRET`.
2. Install dependencies with `npm run install:all`.
3. In one terminal run `npm run dev:api`; in another run `npm run dev:web`.
4. Open `http://localhost:5173` and select **Open demo dashboard**. The seeded demo credentials are available only for local demonstration: `maya@example.demo` / `DemoPass!2026`.

### Firebase Authentication setup

The normal sign-up, sign-in, and password-reset forms use Firebase Email/Password Authentication. In Firebase Console, open **Authentication > Sign-in method**, enable **Email/Password**, and add `localhost` under **Authentication > Settings > Authorized domains** if it is not already listed. Copy `frontend/.env.example` to `frontend/.env` and fill in the web app config from **Project settings > Your apps**.

The backend also needs Firebase Admin credentials in `backend/.env` to verify Firebase ID tokens. Use a service-account JSON in `FIREBASE_SERVICE_ACCOUNT_JSON`, or set `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY`. Restart both servers after changing env files. The demo account intentionally continues using the local demo auth path.

### Firebase Firestore setup

The backend persists its existing store to Firestore when Firebase Admin credentials are present. In Firebase Console, create a project, enable Firestore, create a service account, and copy `backend/.env.example` to `backend/.env`. Set `FIREBASE_SERVICE_ACCOUNT_JSON` to the downloaded service-account JSON on one line, or set `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` individually. Keep these credentials server-side and never expose them in `frontend/.env`.

The backend hydrates its Firestore-backed cache from the `guidepathState` collection at startup and saves changes after API responses. Without Firebase credentials it uses seeded local data for development only. Configure Firebase before storing real safety data. Never use the demo seed account in a public deployment.

## Structure

```text
frontend/            React + Vite accessible dashboard
backend/             Express REST API, auth, device routes and services
docs/                API reference and ESP32 integration guide
```

## Key safety and privacy rules

- Location history is persisted only while the user has explicitly enabled live sharing.
- Caregivers must be authenticated and hold an active, explicit permission grant.
- A device must authenticate using its device ID and assigned secret; device endpoints cannot use a user JWT.
- Location availability is explicit. The UI shows last-known location when GPS is unavailable and never invents a location.
- Production delivery status must come from the provider callback/webhook. `sent` means submitted to a provider, not delivered.

## Production checklist

- Configure Firebase Authentication and Firestore, enable TLS, and use a secret manager.
- Configure Firebase Cloud Messaging in `backend/services/notificationService.js` and monitor push delivery status.
- Issue unique hashed device secrets, rotate/revoke them, and restrict device traffic at the network edge.
- Configure HTTPS-only CORS, monitoring, audit retention, backup/restore, and a consent/revocation workflow.
- Get accessibility testing with people who use screen readers and/or assistive technology before release.

See [API reference](docs/API.md) and [ESP32 integration guide](docs/ESP32.md).
