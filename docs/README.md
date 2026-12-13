# GuardianAI — Real-Time AI Safety System

**AI-powered personal safety, emergency response, and criminal intelligence platform**, built for the **Prakasam Police Hackathon** under the problem statement track *"Women, Child & Senior Citizen Safety."*

Three connected experiences — a **Citizen app**, a **Police dashboard**, and an **Admin console** — talk to each other in real time, backed by a real spam/fraud-detection engine, real geolocation risk scoring, and genuine on-device AI inference (not a mocked demo).

---

## Features

### Implemented and working

**Emergency response**

| Feature | What it does |
|---|---|
| **SOS Emergency Alerts** | One-tap SOS button creates an alert with live GPS location, pushed instantly to every connected police client over Socket.IO, plus an email (name, message, time, coordinates and a Google Maps link, marked as current or last-known location) to every emergency contact the citizen has registered, sent through SMTP. SMS via Twilio is optional. Neither channel ever blocks the police alert. |
| **Voice-Activated SOS** | Each citizen registers a personal trigger phrase (e.g. "help me"). The app listens continuously in the background and auto-fires the same SOS alert the moment it hears that phrase — no button press needed. |
| **Shake-to-Trigger SOS** | Opt-in motion-based trigger using the device's accelerometer. A detected shake opens a 3-second, vibrating, cancellable countdown before firing the same SOS alert — a deliberate safety margin against a dropped phone or a workout, not an instant fire. Handles iOS's explicit motion-permission prompt. |
| **Emergency Contacts** | Citizens maintain a contacts list that's automatically texted (via Twilio) whenever they trigger an SOS, with the citizen's name and a live Google Maps link. |
| **Family & Senior Safe Zones** | Add a ward, draw a geofenced safe zone, and get a real-time alert the moment they drift outside it (three-tier: safe / moderate / danger). |
| **Missing Persons Network** | Citizens file reports (name, age, photo, description, last-seen location). Police see every report in real time as "Missing Cases" and can mark it found. |

**Criminal intelligence & investigation workflow**

| Feature | What it does |
|---|---|
| **Criminal Intelligence Reporting** | Citizens report 11 categories of criminal intelligence (suspicious person, drug activity, human trafficking, illegal weapons, theft, robbery, assault, missing-person info, illegal activities, terrorism-related, other) with photo/video/audio evidence, live location, and an optional-anonymity toggle. Every report gets a unique Case ID (`CI-<year>-<seq>`). |
| **Police Investigation Dashboard** | Full case lifecycle: assign an officer, log a phone verification call (result + notes), advance through Under Review → Citizen Verified → Investigation Started → Action Taken → Resolved (or Reject), each transition timestamped with the acting officer and notes. |
| **Structured Case Resolution** | Police submit a formal resolution (summary, action taken, arrest/evidence/FIR/citizen-safety flags, photo/document/FIR uploads, officer signature) before a case can be marked Resolved — it's then locked from further edits. |
| **Citizen Feedback Loop** | Once resolved, the citizen is notified and prompted to rate the police response (satisfaction, response speed, issue-resolved, officer behavior, would-report-again, comments) — visible back on the police dashboard alongside computed response/resolution time. |
| **Officer Performance Analytics** | Total assigned/resolved, average rating, average response and resolution time, satisfaction rate, top performers, and a monthly-resolved trend chart, per officer. |
| **Persisted Notifications** | Real notification records (not just a live socket badge) for case accepted, officer assigned, police called, investigation started, action taken, case resolved, and feedback requested. |

**Crime intelligence & the AI trust/spam engine**

| Feature | What it does |
|---|---|
| **Crime Reporting + Live Heatmap** | Citizens report incidents by type/severity; duplicate reports within range and time are automatically merged into one incident with a corroboration-based confidence score. Police get a live Leaflet heatmap, monthly trend, category breakdown, and a ranked "Most Dangerous Areas" list. |
| **AI Trust & Spam Detection Engine** | Every SOS/crime report/intelligence case is scored by 9 rule-based checks — submission velocity, duplicate location, duplicate description (ML text similarity), gibberish/junk text, rapid SOS cancellation, physically-impossible travel speed between reports, **cross-jurisdiction "hopping" within a short window**, and prior fake-report history — blended into a spam confidence, authenticity score, and a `genuine / suspicious / possible_spam / confirmed_fake` classification. |
| **Citizen Trust Profiles** | A running trust score per citizen drives automatic restrictions (none → OTP-required → rate-limited → review-mode) as their score drops, with a full police-facing history/timeline and a manual review workflow (genuine / fake / needs investigation / accidental trigger) that feeds back into the score. |
| **Device Intelligence** | Same-device-fingerprint multi-account detection, plus best-effort flagging of known Tor exit-node IPs and disposable-email signup domains — both explicitly non-blocking and clearly labeled as heuristics, not commercial-grade VPN detection (no paid IP-intelligence API is configured). |

**Night safety & policing geography**

| Feature | What it does |
|---|---|
| **Blended Night Safety Score** | Combines real historical SOS-alert density by time of day, nearby crime-incident risk, and distance to the nearest police jurisdiction boundary into one score, bucketed into the same 4-level (Safe/Moderate/Unsafe/Highly Unsafe → green/yellow/orange/red) scheme used elsewhere in the app. Lighting, crowd density, and weather are deliberately **not** factored in — no real data source exists for them, and fabricating one would be dishonest for a safety-critical score. |
| **Police Jurisdiction Boundaries** | Admins define a circular jurisdiction (center + radius) per police station. Every SOS alert is tagged with the boundary it falls inside, or flagged "outside jurisdiction" if it doesn't. |
| **Patrol Priority List** | For a selected jurisdiction, a ranked list of the highest-risk areas inside it, based on real incident density — a prioritization list, not a routed/optimized patrol path. |
| **Cyber-Intelligence Panel** (folded into the Night Safety page for police/admin) | Locked-account count, per-IP credential-stuffing flags, OTP-abuse lockouts, new-device-login signals, and Tor/disposable-email flag counts — all sourced from real logged events, not simulated data. |
| **Lightweight Threat Detection** | Per-account brute-force lockout, per-IP credential-stuffing detection across different accounts, OTP attempt lockout, new-device-at-login flagging, and a hand-rolled rate limiter on auth/OTP routes. Deliberately **excludes** SQL-injection/XSS payload scanning — this stack (Mongoose + React) doesn't fit that threat model. |

**Police identity verification**

| Feature | What it does |
|---|---|
| **Police Registration Pipeline** | A 4-step signup wizard: personal info → police ID/rank/station + ID-card upload → live selfie capture → review & submit. Runs a government-database stand-in match and a real face-similarity check (via the ML service) synchronously at signup; a clear mismatch is a hard reject, a low-confidence/unreachable check falls through to manual admin review. No officer account can log in until an admin approves it. |
| **Admin Approval Console** | Admins review pending/flagged applications (with the uploaded ID card + selfie), approve or reject with a reason, and separately manage police jurisdiction boundaries (create/edit/delete). |

**Maps & AI utilities**

| Feature | What it does |
|---|---|
| **Live Hospital & Police Map** | Real nearby hospitals/police stations via the OpenStreetMap Overpass API — actual name, address, phone, distance, and ETA, sorted nearest-first, with a selectable search radius (2/5/10/20km), Navigate (Google Maps) and Call buttons, and multi-mirror fallback with per-attempt timeouts so one slow public Overpass mirror can't produce a false "nothing found." |
| **AI Weapon Detection** | Real YOLOv8-nano object detection on an uploaded image, flagging knife/scissors as weapon-relevant (stock COCO classes have no gun/fire class). |
| **AI Voice Distress Detection** | OpenAI Whisper transcribes an uploaded or live audio clip and checks it against the citizen's personal trigger phrase first, then a fixed distress-keyword list; a positive match offers a one-tap "Trigger SOS now." |
| **Safety Assistant** | Rule-based, keyword-matched FAQ bot for common questions about using the app (free, offline, no external API — the in-app UI copy about needing an "ANTHROPIC_API_KEY" is itself stale and inaccurate). |
| **Installable Mobile App (PWA)** | A real web app manifest + generated icons so the site can be added to the home screen and opens full-screen like a native app, on Android and iOS. Deliberately no offline mode — SOS/live location/maps all need a live connection anyway, so caching stale UI during an emergency would be actively harmful. |

### Not yet built (roadmap only — do not demo as working)

- **Several pages are literally empty files, not stubs with placeholder UI**: `FakeCall.jsx`, `VoiceAssistant.jsx`, `CommunityMap.jsx`, `LiveTracking.jsx`, the standalone `CrimePrediction.jsx` page, `Settings.jsx`, and the entire `components/ai/` directory (`ChatBot.jsx`, `SafeRoute.jsx`, `CrimePrediction.jsx`) — none are wired into routing and none render anything.
- **Several widgets on the citizen home Dashboard are hardcoded placeholders, not live data**: `StatsCards` (Registered Users/SOS Alerts/Live Tracking/AI Accuracy are fixed numbers), `CrimeChart` (a static monthly array), `MapCard`'s "Nearby Police: 4 Stations" label, and the `AIAssistant` dashboard widget (a text box with no `onClick` handler at all — it does nothing when used). The *real* AI assistant, weapon detection, and voice detection live on the separate `/ai` page and are fully functional.
- Live camera-feed violence/suspicious-activity detection (currently image/audio *upload* only, not a live feed)
- Facial-recognition-based person matching for missing-person cases (currently manual reporting, no AI matching)
- General VPN/proxy detection (only Tor exit-nodes are checkable without a paid IP-intelligence API)
- Polygon/administrative-shape jurisdiction boundaries and a district/state-wide "Senior Officer" role (boundaries are circle-only today; any police account can already use the district/state filters without one)
- Offline PWA support, native mobile app, wearable integration, multi-language voice triggers, CCTV/control-room integration

See [`docs/PPT/GuardianAI_Final_v2.pptx`](PPT/GuardianAI_Final_v2.pptx) for the full pitch deck, including an honest Future Scope slide for these items.

---

## Tech Stack

Every choice below reflects an actual constraint the project ran into, not a default — noted alongside each one.

**Frontend** (`client/`)

| Technology | Why it's here |
|---|---|
| React 18 + Vite 5 | Vite's dev server + HMR made iterating across ~40 pages fast; React's component model fit a UI with heavy state reuse (auth, sockets, location) across many routes |
| React Router 7 | Client-side routing with per-route role guards (`ProtectedRoute`) for the citizen/police/admin split, without a full page reload on navigation |
| Axios | A single interceptor (`services/api.js`) attaches the JWT and device fingerprint header to every request — cleaner than repeating that on raw `fetch` calls everywhere |
| Socket.IO client | SOS alerts, intelligence-case updates, and notifications all need to reach police/citizens the instant they happen — polling would either be slow or hammer the API; Socket.IO gives room-based push (`police` room, `user:<id>` rooms) for free |
| Leaflet / React-Leaflet | Every map in the app (SOS location, crime heatmap, nearby hospitals/police, night-safety zones) needed to work with **no API key and no billing** — Leaflet + OpenStreetMap tiles are free and self-hostable, unlike Google Maps |
| Recharts | Declarative, React-native charting for the analytics dashboards (officer performance, trust trends, crime trends) — no imperative canvas/D3 wiring needed |
| Tailwind CSS | Installed for utility-class styling, though in practice most pages ended up as one plain CSS file per page (established early and kept for consistency) — Tailwind is available but isn't the dominant convention today |
| Framer Motion, React Hot Toast, React Icons | Animation, toast feedback (used on essentially every mutating action), and a consistent icon set (`react-icons/fa`) across the whole UI |
| Web App Manifest + generated icons | Makes the app installable to a phone's home screen (a real ask for a safety app people need one tap away) — no service worker/offline cache, deliberately, since SOS/location/maps all need a live connection anyway and stale cached data during an emergency would be actively harmful |

**Backend** (`server/`)

| Technology | Why it's here |
|---|---|
| Node.js + Express 4 | Same language as the frontend (one team, one mental model for the JWT payload shape, the WebSocket event contracts, etc.); Express is minimal enough that ~17 controllers stayed readable without a heavier framework's conventions getting in the way |
| MongoDB + Mongoose 8 | The data model grew organically and fast (5 collections at first, 17 by the end) — document schemas absorbed new fields (e.g. `SOSAlert.boundaryId`, `User.isDisposableEmail`) without migrations a relational schema would have needed |
| Socket.IO (server side) | Pairs with the client above; room-based (`police`, `user:<id>`) broadcast is exactly the "who gets notified" model this app needs |
| JWT (`jsonwebtoken`) + bcryptjs | Stateless auth — no server-side session store to keep in sync across the real-time layer; bcrypt is the standard for password hashing, never reversible, never logged |
| Hand-rolled sliding-window rate limiter | A real security requirement (throttle login/signup/OTP), but simple enough (~30 lines) that adding a dependency for it wasn't worth it — this project generally prefers a small hand-rolled utility over a new package when the logic is this contained (see also the disposable-email domain list and the Tor exit-node checker) |
| Twilio | SMS delivery for SOS-alert texts to emergency contacts and OTP codes — the most established SMS API with a workable free trial for a hackathon-scale project |
| OpenStreetMap Overpass API | Real nearby hospital/police data for the Live Map, again with no API key/billing — direct continuation of the "no paid maps API" decision on the frontend |
| The Tor Project's public exit-node list | The only *real*, checkable network-intelligence signal available without a paid IP-intelligence subscription — used honestly as "possible Tor," never oversold as full VPN/proxy detection |
| Morgan, dotenv, CORS | Request logging, environment config, and explicit cross-origin rules now that the frontend (Vercel) and backend (Railway) are deployed on different domains |

**ML microservice** (`ml/`)

| Technology | Why it's here |
|---|---|
| Python + FastAPI + Uvicorn | The AI/ML ecosystem (Ultralytics, Whisper, sentence-transformers, facenet-pytorch) is Python-first — there's no equivalent-quality Node tooling for any of these models; FastAPI gives async request handling plus automatic request validation (Pydantic) with very little boilerplate |
| Ultralytics YOLOv8n | The **nano** variant specifically — small enough to run real-time object detection on CPU (no GPU infra needed for a hackathon deployment), at the cost of being limited to stock COCO classes (no gun/fire class, documented honestly rather than oversold) |
| OpenAI Whisper | Runs the transcription locally once downloaded — no per-request API cost or external dependency at inference time, which matters for something in the SOS path (Voice SOS) that shouldn't fail if a third-party API has an outage |
| sentence-transformers | Powers duplicate-crime-report detection (semantic similarity between descriptions) — reuses the `torch` install already pulled in by YOLOv8/Whisper rather than adding a second ML framework |
| facenet-pytorch | Powers police-registration selfie-vs-ID-card face matching — chosen specifically over `face_recognition`/`dlib` because it installs from pure pip wheels; `dlib` needs a CMake + C++ toolchain that would have complicated both local setup and the Railway deploy |
| Pillow | Image decoding/preprocessing ahead of YOLO inference |
| `ffmpeg` (system binary, not a pip package) | Whisper shells out to it for audio decoding — the one non-Python dependency in this service, which is why it needed its own `nixpacks.toml` entry when deployed |

**Deployment**

| Platform | Why it's here |
|---|---|
| Vercel (`client/`) | Purpose-built for static SPA hosting — auto-detected Vite, zero config, instant global CDN |
| Railway (`server/` + `ml/` + MongoDB) | Vercel's serverless functions don't support Socket.IO's persistent WebSocket connections, and the ML service's model weights need a long-lived process with everything cached in memory — Railway runs both as always-on services, in the same project as a provisioned MongoDB, with a private network between them |

**Architecture:** three independent services — client, API server, ML service — over REST + WebSockets, with JWT-based role access control (`citizen` vs `police` vs `admin`).

---

## Project Structure

```
Safety App-AI/
├── client/                  # React + Vite frontend
│   └── src/
│       ├── pages/           # Route-level views (Dashboard, SOS, NightSafety, CrimeIntelligence,
│       │                    #   ReportIntelligence, IntelligenceCaseDashboard, OfficerAnalytics,
│       │                    #   TrustDashboard, AdminDashboard, Maps, ...)
│       ├── components/      # Reusable UI (sos/, dashboard/, maps/, common/, policeSignup/)
│       ├── context/         # AuthContext, VoiceSOSContext, ShakeSOSContext
│       ├── services/        # API clients (one file per backend resource)
│       ├── hooks/           # useLocation, useAuth, ...
│       ├── utils/           # geo.js (Haversine), deviceFingerprint.js, image.js, ...
│       └── routes/          # AppRoutes.jsx (route table + role guards)
├── server/                  # Node/Express API
│   ├── controllers/         # Route handlers (17 controllers)
│   ├── models/               # Mongoose schemas (17 collections)
│   ├── routes/               # Express routers (14 route files)
│   ├── middleware/           # requireAuth / requireRole / rateLimiter
│   ├── sockets/              # Socket.IO wiring
│   ├── config/                # db.js, jwt.js
│   └── utils/                 # trustEngine, deviceIntelligence, crimeRisk, boundaryEngine,
│                               #   torExitList, disposableEmailDomains, safetyBot, sms, geo, ...
├── ml/                       # FastAPI AI microservice
│   ├── app.py                # /detect/weapon, /detect/voice endpoints
│   └── model.py               # YOLOv8 + Whisper inference helpers
└── docs/                      # This file, architecture/API/DB notes, pitch deck (PPT/), images
```

---

## Getting Started

### Prerequisites
- Node.js 18+
- Python 3.10+
- MongoDB running locally (or a connection string to a hosted instance)
- `ffmpeg` on your system PATH (required by Whisper for audio decoding)

### 1. Backend API (`server/`)
```bash
cd server
npm install
cp .env.example .env   # fill in MONGO_URI, JWT_SECRET, and optionally Twilio credentials
npm run dev             # starts on http://localhost:5000
```

### 2. ML microservice (`ml/`)
```bash
cd ml
python -m venv venv
./venv/Scripts/activate   # or source venv/bin/activate on macOS/Linux
pip install -r requirements.txt
python app.py              # starts on http://localhost:8000
```

### 3. Frontend (`client/`)
```bash
cd client
npm install
# .env should already point at the above two services:
#   VITE_API_URL=http://localhost:5000/api
#   VITE_SOCKET_URL=http://localhost:5000
#   VITE_ML_URL=http://localhost:8000
npm run dev                # starts on http://localhost:5173
```

Sign up as a **citizen** or **police** account from the app's signup page — the role determines which dashboard and sidebar links you see. `admin` accounts are provisioned directly (there's no public admin signup) and get their own console for police-verification approval and jurisdiction-boundary management.

---

## Environment Variables

**`server/.env`**

| Variable | Purpose |
|---|---|
| `PORT` | API server port (default 5000) |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` / `JWT_EXPIRES_IN` / `JWT_POLICE_EXPIRES_IN` | Auth token signing (police tokens use a shorter default expiry) |
| `CLIENT_URL` | Allowed CORS origin for the frontend |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | One shared sender account for SOS emails (e.g. Gmail with an App Password). Leave blank to disable email alerts |
| `SOS_TIMEZONE` | Timezone shown in SOS emails (default `Asia/Kolkata`) |
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_PHONE_NUMBER` | Optional — leave blank to disable SMS (SOS still works, emergency-contact texting and OTP delivery just silently skip) |

**`client/.env`**

| Variable | Purpose |
|---|---|
| `VITE_API_URL` | Base URL of the API server |
| `VITE_SOCKET_URL` | Base URL for the Socket.IO connection |
| `VITE_ML_URL` | Base URL of the ML microservice |
