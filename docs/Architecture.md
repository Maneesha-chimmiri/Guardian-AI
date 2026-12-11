# GuardianAI — Architecture

This document describes how the system is actually wired together, based on the code in `client/`, `server/`, and `ml/`.

---

## 1. High-Level Overview

Three independent services, talking over REST and WebSockets:

```
┌─────────────────────┐        REST + WebSocket (JWT)        ┌──────────────────────┐
│       Client         │ ───────────────────────────────────▶ │     API Server        │
│   React + Vite        │ ◀─────────────────────────────────── │   Node.js + Express    │
│   :5173                │  sos:new / intelligence-case:new /   │   :5000                │
└─────────┬────────────┘  notification:new / crime:incident-*  └───────────┬───────────┘
          │                       / trust:report-assessed / ...             │
          │  REST (image / audio)                                          │ Mongoose
          ▼                                                                 ▼
┌──────────────────────┐                                         ┌──────────────────────┐
│    ML Service          │                                         │      MongoDB           │
│  Python + FastAPI       │                                         │  (guardian-ai db)       │
│    :8000                │                                         │  17 collections         │
│  YOLOv8n · Whisper      │                                         └──────────────────────┘
└──────────────────────┘

┌──────────────────────┐
│  OpenStreetMap          │  ◀── called directly from the browser (client/src/services/mapService.js)
│  Overpass API            │      for nearby hospitals/police stations — not proxied through the API server
└──────────────────────┘

┌──────────────────────┐
│  Tor Project bulk        │  ◀── polled periodically by the API server itself
│  exit-node list           │      (server/utils/torExitList.js), not by the client
└──────────────────────┘
```

- The **client never talks to MongoDB directly** — all persistence goes through the API server.
- The **client never talks to the ML service through the API server** — image/audio detection calls go straight from the browser to the FastAPI service (`VITE_ML_URL`), keeping heavy inference off the Node process.
- The **client also calls the OpenStreetMap Overpass API directly** (nearby hospitals/police stations) — again bypassing the API server, since it's public read-only geodata with no auth/state involved.
- The API server is the single source of truth for auth, data, real-time events, and background intelligence gathering (Tor exit-list refresh).

---

## 2. Components

### Client (`client/`)
- React 18 SPA (Vite dev server / static build)
- Route-level pages under `src/pages/`, gated by `ProtectedRoute` (`src/components/common/ProtectedRoute.jsx`) which checks the logged-in user's `role` (`citizen` | `police` | `admin`) — supports both a single required `role` and a `roles` array for routes shared by more than one role (e.g. Officer Analytics is `police`+`admin`)
- Some pages branch their own JSX by role rather than having a separate route per role — e.g. `NightSafety.jsx` renders the same citizen risk view for everyone, but appends a police/admin-only cyber-intelligence + boundary + patrol-priority section when `user.role !== 'citizen'`
- Global providers mounted once in `main.jsx`, above the router:
  - `AuthProvider` — holds the logged-in user + JWT (persisted in `localStorage`; **not auto-refreshed** — a role change server-side, e.g. a police approval, only reflects client-side after the next login)
  - `VoiceSOSProvider` — runs the always-on Voice SOS mic listener for the lifetime of a citizen session, independent of which page is open
  - `ShakeSOSProvider` — runs the always-on (opt-in) accelerometer listener for Shake SOS, same lifetime model as Voice SOS

### API Server (`server/`)
- Express app (`server.js`) exposing REST routes under `/api/*`:
  - `/api/auth` — signup (citizen + police), login, get/update profile
  - `/api/sos` — create/list/resolve/cancel SOS alerts
  - `/api/contacts` — emergency contacts CRUD
  - `/api/wards` — family/senior ward CRUD + safe-zone geofencing
  - `/api/missing-persons` — missing-person reports
  - `/api/safety-intel` — blended night-time area risk scoring + cyber-intelligence summary
  - `/api/ai` — rule-based safety chat assistant (no external LLM)
  - `/api/crime` — crime incident reporting, heatmap, statistics, patrol priority
  - `/api/police-verification` — admin review of pending/flagged officer registrations
  - `/api/police-registry` — the government-database stand-in police registry (admin CRUD)
  - `/api/trust` — citizen trust profiles, spam/fake report review, analytics
  - `/api/intelligence-cases` — the criminal-intelligence case workflow end to end
  - `/api/notifications` — persisted citizen notifications
  - `/api/boundaries` — police jurisdiction boundary CRUD/lookup
- A raw HTTP server wraps the Express app so Socket.IO can attach to the same port (`server.js`)
- `requireAuth` middleware verifies the JWT and loads `req.user`; `requireRole('police'|'citizen'|'admin', ...)` gates role-specific routes (accepts multiple roles)
- A hand-rolled in-memory sliding-window rate limiter (`middleware/rateLimiter.js`) is applied ahead of `/api/auth/login`, `/api/auth/signup`, `/api/auth/signup/police`, and `/api/trust/otp/request` — genuinely blocks with `429` past a threshold (safe to hard-block since none of these are on the SOS emergency path)
- MongoDB connects in the background at boot — a slow/unavailable DB doesn't block the HTTP/Socket.IO server from coming up (`/api/health` stays reachable either way)

### ML Service (`ml/`)
- Standalone FastAPI microservice, deliberately decoupled from the Node API
- `POST /detect/weapon` — YOLOv8-nano object detection on an uploaded image, flags knife/scissors as weapon-relevant (honest about the COCO class limitation — no gun/fire class in the stock model)
- `POST /detect/voice` — Whisper transcribes uploaded/recorded audio; checks the transcript against an optional per-user `trigger_phrase` first, then a fixed distress-keyword list
- Also backs the govt-DB/face-match step of police registration (`server/utils/faceVerificationClient.js` calls it) — fails closed on a clear mismatch, falls through to manual admin review if the service is unreachable
- Models are lazily loaded once and cached in memory on first request

### Database
- MongoDB via Mongoose, 17 collections (see `docs/DatabaseDesign.md` for the full schema-by-schema breakdown): `User`, `SOSAlert`, `EmergencyContact`, `MissingPersonReport`, `Ward`, `CrimeIncident`, `IncidentReport`, `IntelligenceCase`, `Notification`, `TrustProfile`, `ReportAssessment`, `DeviceProfile`, `Otp`, `PoliceRegistry`, `PoliceVerification`, `PoliceBoundary`, `LoginEvent`

---

## 3. Real-Time Layer (Socket.IO)

Set up once in `server/sockets/index.js`, attached to the same HTTP server as the REST API.

**Connection & room membership** — on connect, the socket reads a JWT from the handshake (`auth.token` or `query.token`), verifies it, and joins a room based on role:

| Role | Room joined |
|---|---|
| `police` | `police` (one shared room — every officer gets every event; `admin` clients that also connect land here too where relevant) |
| `citizen` | `user:<their own id>` (private room — only they get events addressed to them) |

An invalid/missing token still allows the socket to connect, but it joins no room (so it receives nothing).

**Events**

| Event | Direction | Emitted when |
|---|---|---|
| `sos:new` | server → `police` room | A citizen creates an SOS alert |
| `sos:location` | client → server → `police` room | Citizen's browser streams a location update while their alert is active |
| `sos:resolved` | server → `police` room | An officer resolves or a citizen cancels an alert |
| `sos:ack` | server → `user:<id>` room | The specific citizen whose alert was resolved gets notified to stop streaming location |
| `ward:zoneAlert` | server → `user:<guardian id>` | A monitored ward's location update flags them outside their geofenced safe zone |
| `intelligence-case:new` | server → `police` room | A citizen submits a new criminal intelligence case |
| `intelligence-case:updated` | server → `police` room | A case is assigned/verified/advanced/resolved/rejected |
| `intelligence-case:feedback` | server → `police` room | A citizen submits feedback on a resolved case |
| `notification:new` | server → `user:<id>` room | Any persisted citizen notification is created (case accepted, officer assigned, resolved, feedback requested, ...) |
| `crime:incident-created` / `crime:incident-updated` | server → `police` room (and broadcast) | A crime report creates or merges into an incident |
| `trust:report-assessed` | server → `police` room | The AI trust/spam engine finishes scoring a new SOS/crime report/intelligence case |

This design means the police dashboard never polls — every state change reaches every connected officer within one WebSocket round trip.

---

## 4. Key Flows

### SOS Emergency Alert (manual, voice, or shake)
```
Citizen taps SOS / says their trigger phrase / shakes their phone hard for 3s
   → POST /api/sos {lat, lng, message}
   → findBoundaryForLocation() tags the alert with its police jurisdiction boundary (or null)
   → SOSAlert.create() + io.to('police').emit('sos:new', ...)
   → assessReport() runs the AI trust/spam engine, emits 'trust:report-assessed'
   → recordDeviceSighting() updates device-fingerprint intelligence (multi-account / Tor flag)
   → EmergencyContact lookup → Twilio SMS to each contact (if configured)
   → Police dashboard updates instantly (no refresh)

While alert is active:
   Citizen's browser → socket.emit('sos:location') every position update
   → server finds their active alert, updates lat/lng, re-emits to 'police'

Officer clicks Resolve
   → PATCH /api/sos/:id/resolve
   → io.to('police').emit('sos:resolved') + io.to('user:<id>').emit('sos:ack')
   → citizen's client stops streaming location
```

### Criminal Intelligence Case (citizen tip → full investigation → citizen feedback)
```
Citizen submits a tip (incident type, title, description, evidence, live location, anonymous?)
   → POST /api/intelligence-cases → unique Case ID generated, assessReport() scores it,
     io.to('police').emit('intelligence-case:new')

Police assign an officer → verify by phone call (result + notes) → advance status
  (Under Review → Citizen Verified → Investigation Started → Action Taken)
   → each transition timestamped with officer + notes, io.emit('intelligence-case:updated')
   → status-appropriate Notification created + emitted to the citizen

Police submit a structured Resolution (summary, action, arrest/evidence/FIR/safety flags,
  uploads, officer signature) → case locks as Resolved
   → citizen gets a "feedback requested" Notification

Citizen submits Feedback (ratings + comments) — only allowed once status is Resolved
   → visible on the police dashboard next to computed response/resolution time
   → feeds Officer Performance Analytics (GET /api/intelligence-cases/analytics/officers)
```

### AI Trust & Spam Detection (runs on every SOS / crime report / intelligence case)
```
New report arrives → utils/trustEngine.js#assessReport()
   → 9 rule checks run: velocity, duplicate location, duplicate description (ML similarity),
     gibberish text, rapid cancellation, impossible travel speed, jurisdiction hopping,
     prior fake-report history
   → triggered rules blend into spamConfidence (0-100) → classification
     (genuine / suspicious / possible_spam / confirmed_fake)
   → ReportAssessment persisted; TrustProfile.trustScore adjusted, which drives
     restrictionLevel (none → otp_required → rate_limited → review_mode)
   → police can review any assessment (genuine/fake/needs investigation/accidental trigger)
     via TrustDashboard, which applies a further trust-score delta
```

### Police Registration & Verification
```
Officer submits the 4-step signup wizard (personal info, police ID/rank/station + ID card,
  live selfie, review) → POST /api/auth/signup/police
   → fraud pre-check (duplicate policeId/mobile/officialEmail/aadhaar)
   → govt-database stand-in match (utils/policeRegistryAdapter.js) — hard reject if no match
   → face-similarity check against the ML service — hard reject on a clear mismatch,
     falls through to manual review if the ML service is unreachable
   → account created as role:'citizen' + a linked PoliceVerification record — no token issued,
     officer cannot log in yet
Admin reviews pending/flagged applications (with ID card + selfie) → approve or reject
   → approval is the ONLY path that ever promotes User.role to 'police'
```

### Police Jurisdiction Boundaries & Blended Night Safety
```
Admin defines a circular jurisdiction (center + radiusKm) per station via the Admin console
   → PoliceBoundary stored; every subsequent SOS alert is tagged withinJurisdiction / boundaryId

Client requests risk for current location → GET /api/safety-intel/risk
   → blends: SOS-alert density by time-of-day (existing) + nearby crime-incident risk
     (reusing utils/crimeRisk.js) + capped distance-to-nearest-boundary contribution
   → bucketed into the same 4-level (very_high/high/medium/low → red/orange/yellow/green)
     scheme used by Crime Intelligence
   → police/admin additionally see a boundary filter, cyber-intelligence stat cards, and a
     patrol-priority list (highest-risk zones inside the selected boundary) on the same page
```

### Missing Person Report
```
Citizen files report → POST /api/missing-persons {name, age, photo, description, lastSeenLocation}
   → server rejects the request (403) if the requester's role is 'police' —
     this channel is citizen-owned by design, enforced server-side not just hidden in the UI
   → All active reports are visible to police as "Missing Cases" via GET /api/missing-persons
   → Either the original reporter or any police account can PATCH /:id/found
```

---

## 5. Auth & Authorization

- **Signup/Login** (`/api/auth`) issue a JWT containing `{ id, role }` (police tokens additionally carry `station`, `rank`, `permissions`), signed with `JWT_SECRET`, expiring per `JWT_EXPIRES_IN` (`JWT_POLICE_EXPIRES_IN` for police, shorter by default)
- The client stores the token in `localStorage` and attaches it as `Authorization: Bearer <token>` on every API request (`services/api.js` interceptor) and on the Socket.IO handshake (`services/socket.js`)
- **`requireAuth`** middleware verifies the token and loads the full `User` document onto `req.user` **fresh from the database on every request** — role checks are never trusted from the JWT payload alone, so a role change (e.g. police approval) takes effect on the very next request, even before the citizen logs out
- **`requireRole(...roles)`** middleware gates specific routes to one or more of `citizen` / `police` / `admin`
- **Login security**: per-account brute-force lockout (5 failed attempts → 15-minute lock, tracked on `User`), plus a separate per-IP credential-stuffing signal across *different* accounts (`LoginEvent` + an aggregation query), a "new device at this account" flag on every successful login, and a rate limiter on the login route itself
- **OTP security**: attempt-counted with the same lockout shape as login (5 wrong codes → 15-minute lock), for the citizen-restriction OTP-required flow
- Passwords are hashed with `bcryptjs` before save (`User` model `pre('save')` hook) — never stored or returned in plaintext
- Role-based UI hiding (e.g. citizens don't see the missing-person creation form, or the police/admin-only Night Safety sections) is **defense in depth only** — the actual boundary is enforced server-side in the controller/middleware, since a hidden button is not a security control

---

## 6. Why Three Separate Services

- **Client / API separation** is standard SPA + REST practice — enables independent deployment and scaling.
- **ML service kept separate from the Node API** rather than embedded, because:
  - Python has the mature ML ecosystem (Ultralytics, Whisper) — no equivalent-quality Node libraries
  - Model inference is CPU/GPU-heavy and shouldn't share a process with the request-latency-sensitive real-time Socket.IO layer
  - It can be scaled, restarted, or swapped independently of the main API (e.g. swapping in a custom-trained weapon model, or a real government police database, later requires no changes to `server/`)

---

## 7. Known Architectural Gaps (honest, not aspirational)

- Voice SOS and Shake SOS only run while the browser tab is open — there is no native background service, so both stop if the tab/browser is closed (a real browser/PWA limitation, not a bug). The installable PWA shell doesn't change this — no service worker is registered.
- The ML service holds model weights in-memory per process — no shared cache across multiple instances if scaled horizontally.
- No message queue / retry layer for Twilio SMS — a failed send is logged, not retried.
- Police jurisdiction boundaries are **circles only** (center + radius) — no polygon/administrative-boundary shapes, and containment is a plain distance check, not real GIS geometry. No `2dsphere` geospatial indexing exists anywhere in the schema (`lat`/`lng` are plain numbers everywhere) — fine at the current data scale, would need proper geospatial indexes before handling a real city's alert volume.
- VPN/proxy detection is explicitly **not** implemented beyond Tor exit-nodes (a public list) — reliable general VPN detection needs a paid IP-intelligence API this project doesn't have. Disposable-email detection is a hand-curated static domain list, not exhaustive.
- The patrol-priority list is a risk-ranked area list, not a routed/optimized patrol path — there is no route-planning/pathfinding anywhere in the system.
- `client/src/pages/{FakeCall,VoiceAssistant,CommunityMap,LiveTracking,CrimePrediction,Settings}.jsx` and the entire `components/ai/` directory are empty files, unreachable from the router — see `docs/README.md` for the full list of what's real vs. not.
- Several widgets on the citizen home `Dashboard.jsx` render hardcoded placeholder data (`StatsCards`, `CrimeChart`, part of `MapCard`, and the decorative `AIAssistant` widget) rather than live values — the *real* AI assistant/weapon/voice detection live on the separate `/ai` page.
