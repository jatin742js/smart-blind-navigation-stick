# ESP32 integration guide

## Provisioning

1. An authenticated owner registers a device via `POST /api/device/register`.
2. Display the returned one-time secret only during setup, then store it in ESP32 NVS or a secure element where available.
3. Use HTTPS with certificate validation. Never log the secret or embed production values in public sample code.
4. Send `X-Device-ID` and `X-Device-Secret` headers on every device request.

For local Wi-Fi testing, use the computer's LAN IP in the ESP32 URL, for example `http://192.168.1.20:4000/api/device/sensor-data`; never use `localhost` or `127.0.0.1` on the ESP32. The seeded local device uses the `DEVICE_API_KEY` value from `backend/.env` as its secret and the device ID `STICK_001`.

## Suggested event sequence

```text
physical button interrupt
  → debounce and capture latest valid GPS fix
  → POST /device/emergency (or mark gpsStatus=unavailable)
  → backend authenticates device
  → event is created using the reported/latest known location
  → notification service queues authorised selected contacts
  → dashboard receives updated event/device status
```

The firmware must not fabricate coordinates. If a recent fix is unavailable, send `gpsStatus: "unavailable"` and omit coordinates only after the API is extended to accept that state; the current validation endpoint intentionally expects valid coordinates for an emergency. The backend can then explicitly tell contacts that location is unavailable or uses an actual last-known stored point.

## Sample Arduino-style pseudocode

```cpp
// secrets are provisioned values; do not commit them.
HTTPClient http;
http.begin("https://your-api.example/api/device/emergency");
http.addHeader("Content-Type", "application/json");
http.addHeader("X-Device-ID", deviceId);
http.addHeader("X-Device-Secret", deviceSecret);

bool httpRequestInFlight = false;

int postJson(const char* url, const String& body) {
  if (httpRequestInFlight) return -1; // Do not overlap sensor and SOS requests.
  httpRequestInFlight = true;

  HTTPClient http;
  http.setTimeout(10000);
  http.begin(url);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-ID", deviceId);
  http.addHeader("X-Device-Secret", deviceSecret);
  int code = http.POST(body); // Sends the JSON body and its correct Content-Length.
  if (code > 0) {
    String response = http.getString();
    Serial.printf("HTTP %d: %s\n", code, response.c_str());
  } else {
    Serial.printf("HTTP connection failed: %s\n", http.errorToString(code).c_str());
  }
  http.end();
  httpRequestInFlight = false;
  return code;
}

String body = String("{") +
  "\"deviceId\":\"" + deviceId + "\", " +
  "\"event\":\"EMERGENCY_BUTTON\", " +
  "\"latitude\":" + String(gps.latitude(), 6) + "," +
  "\"longitude\":" + String(gps.longitude(), 6) + "," +
  "\"accuracy\":" + String(gps.hdop()) + "," +
  "\"gpsStatus\":\"available\", " +
  "\"battery\":" + String(readBatteryPercent()) + "," +
  "\"timestamp\":\"2026-09-03T10:30:00Z\"}";
int code = postJson("https://your-api.example/api/device/emergency", body);
if (code < 200 || code >= 300) {
  // Keep the event queued locally and retry later with backoff.
}
```

For the SOS button, call the same `postJson()` helper with
`/api/emergency` and a JSON body containing `deviceId`, `type: "SOS"`,
`latitude`, `longitude`, and `gpsAvailable`. The helper must set
`X-Device-ID` and `X-Device-Secret` from provisioned variables and must never
print the secret. Print `SOS SENT SUCCESSFULLY` only when the return code is
between 200 and 299. Print `SOS AUTHENTICATION FAILED` for 401, `SOS BAD
REQUEST` for 400, `SOS SERVER ERROR` for 500, and `SOS CONNECTION FAILED` when
`http.POST()` returns a negative error code. Do not print a success message
after a non-2xx response.

Use the same `postJson()` helper for sensor telemetry, changing only the URL and
JSON fields, for example `POST /api/device/sensor-data`. Build JSON with a JSON
serializer in the real firmware when available; do not hand-build values that
may contain unescaped quotes. Treat only a `2xx` response as accepted, keep the
request interval bounded, and do not start a sensor POST while an SOS POST is in
progress.

Use an NTP-derived ISO 8601 UTC timestamp rather than the example literal. Queue unsent messages locally if connectivity is down; use exponential backoff, cap retries, and preserve a unique event ID so retries do not create duplicate emergency events. For scale, forward telemetry through MQTT or a WebSocket gateway into the same validation/service layer.

## Sensor and location cadence

- Send sensor readings at a bounded interval and only on meaningful change if bandwidth is constrained.
- Send location only while the user has explicitly enabled live sharing; check server policy periodically.
- For battery/device heartbeat, send minimal telemetry. Avoid including health or personal data in logs.
- Hardware emergency behaviour must have a local audible/tactile confirmation independent of internet availability.
