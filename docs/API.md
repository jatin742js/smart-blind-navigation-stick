# API reference

Base URL: `http://localhost:4000/api` in development. All JSON request bodies require `Content-Type: application/json`.

## Authentication

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/register` | none | Create a user account (`name`, `email`, `phone`, password minimum 10 chars). |
| POST | `/auth/firebase` | none | Verify a Firebase ID token and return the application user profile. |
| POST | `/auth/forgot-password` | none | Generic reset response; do not enumerate accounts. |
| GET | `/auth/me` | Bearer JWT | Current user. |
| GET/PUT | `/users/profile` | Bearer JWT | Read/update profile and optional health fields. |
| GET/PUT | `/users/settings` | Bearer JWT | Read/update consent and dashboard settings. |

Include a user token as `Authorization: Bearer <jwt>`.

## User dashboard

| Method | Path | Purpose |
|---|---|---|
| GET | `/dashboard/overview` | Combined dashboard snapshot. |
| GET | `/dashboard/locations` | Consent-based stored location history. |
| GET | `/dashboard/notifications` | Notification audit list. |
| GET/POST | `/contacts` | List/create emergency contacts. |
| PUT/DELETE | `/contacts/:id` | Update/remove one owned emergency contact. |
| GET | `/emergency/history` | Emergency timeline. |
| GET | `/emergency/:id` | Event details, location and notification records. |
| POST | `/emergency/:id/cancel` | Cancel an active event inside policy window. |

## Device API

Hardware requests must send `X-Device-ID` and `X-Device-Secret`. Do **not** put the secret in a URL, public firmware repository, or browser application. Provision a unique secret per device and rotate it when needed.

| Method | Path | Purpose |
|---|---|---|
| POST | `/device/register` | User JWT; provision a device and return its one-time secret. |
| GET | `/device/status` | User JWT; current device and sensor status. |
| POST | `/device/location` | Device secret; accept validated GPS telemetry. Stored only with enabled sharing consent. |
| POST | `/device/sensor-data` | Device secret; accept ultrasonic data. |
| POST | `/device/emergency` | Device secret; accept a physical-button event and create emergency event. |
| POST | `/emergency` | Device secret; accept the ESP32 SOS payload and create an emergency event. |

### ESP32 SOS request

The ESP32 SOS endpoint uses the same device authentication as `/device/sensor-data`:

```http
POST /api/emergency
X-Device-ID: STICK_001
X-Device-Secret: <provisioned-device-secret>
Content-Type: application/json

{
  "deviceId": "STICK_001",
  "type": "SOS",
  "latitude": 30.3165,
  "longitude": 78.0322,
  "gpsAvailable": true
}
```

The endpoint returns `201` after storing the emergency location and queueing the
existing caregiver notifications. Missing or invalid device headers return `401`;
invalid SOS JSON returns `422`.

### Emergency request

```http
POST /api/device/emergency
X-Device-ID: STICK_001
X-Device-Secret: <provisioned-device-secret>
Content-Type: application/json

{
  "deviceId": "STICK_001",
  "event": "EMERGENCY_BUTTON",
  "latitude": 30.3165,
  "longitude": 78.0322,
  "accuracy": 8.5,
  "battery": 78,
  "gpsStatus": "available",
  "timestamp": "2026-09-03T10:30:00Z"
}
```

The service validates the device ID/secret, creates an event, uses the just-reported location or latest stored location, queues selected contacts, and records every state. In this reference app the notification service is an adapter seam; add a configured provider and callbacks before treating `sent` or `delivered` as real.

## HTTP status conventions

- `201` resource created; `202` accepted async request; `204` deleted.
- `401` missing/invalid credentials; `403` authenticated but not allowed; `409` conflicting state; `422` validation error.
- Auth and API requests are rate-limited. Apply network/WAF limits and device-specific quotas in production.
