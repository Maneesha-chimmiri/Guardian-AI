# GuardianAI — API Documentation

Base URL: `http://localhost:5000/api` (`VITE_API_URL` on the client)

All endpoints except `/auth/signup`, `/auth/signup/police`, and `/auth/login` require:
```
Authorization: Bearer <JWT>
```

**Error shape** (all errors, any endpoint):
```json
{ "message": "Human-readable error message" }
```
Status codes: `400` validation, `401` auth, `403` forbidden (wrong role/owner), `404` not found, `409` conflict (e.g. duplicate email), `423` locked (account/OTP lockout), `429` rate limited, `500` server error.

**Rate limiting**: `/auth/login` (10 req / 10 min per IP), `/auth/signup` (5 / hour), `/auth/signup/police` (3 / hour), and `/trust/otp/request` (3 / 10 min) are guarded by a hand-rolled in-memory sliding-window limiter (`server/middleware/rateLimiter.js`) — genuinely returns `429`, since none of these routes are on the SOS emergency path.

---

## Auth — `/api/auth`

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| POST | `/signup` | none | `{ name, email, password }` | `201 { token, user }` |
| POST | `/signup/police` | none | `{ name, email, password, policeId, rank, station, officialEmail, mobile, aadhaar?, idCardImage, selfieImage }` | `201 { message, verificationStatus }` — **no token**, account can't log in until admin-approved |
| POST | `/login` | none | `{ email, password, role? }` | `200 { token, user }` |
| GET | `/me` | required | — | `200 { user }` |
| PATCH | `/me` | required | `{ sosPhrase? }` | `200 { user }` |

`user` shape: `{ id, name, email, role, sosPhrase, lastLoginAt }`. `role` is `"citizen"`, `"police"`, or `"admin"`; public `/signup` always creates a `citizen` (police access only ever comes through `/signup/police` + admin approval). Login rejects (403) if the account's actual role doesn't match the `role` passed in — with a specific message if a citizen's police application is still pending or was rejected. A locked-out account (5 failed attempts) gets `423` with a minutes-remaining message.

`/signup/police` runs, synchronously, before any account is created: a fraud pre-check (duplicate policeId/mobile/officialEmail/aadhaar → `409`), a government-database stand-in match (no match → `400 Invalid Police Credentials`), and a face-similarity check against the ML service (clear mismatch → `400 Face Verification Failed`; ML service unreachable → falls through to manual review, not a hard reject). The account is created `role: 'citizen'` either way, with a linked `PoliceVerification` record — only an admin approval (`PATCH /api/police-verification/:id/approve`) ever promotes it to `role: 'police'`.

Every login also logs a `LoginEvent` (success/failure, IP, device fingerprint) feeding the cyber-intelligence signals under `/safety-intel/cyber-summary`, and flags a first-time device+account combination as a possible account-takeover signal — purely informational, never blocks the login.

---

## SOS Alerts — `/api/sos`

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| POST | `/` | any | `{ lat, lng, message? }` | `201 { ...alert, smsEnabled, contactsTotal, contactsNotified }` |
| GET | `/` | **police only** | — | `200 [alert, ...]` — all `active` alerts |
| GET | `/mine` | any | — | `200 [alert, ...]` — the caller's own alerts |
| PATCH | `/:id/resolve` | **police only** | — | `200 alert` |
| PATCH | `/:id/cancel` | owner only | — | `200 alert` — "I pressed it by accident" |

`alert` shape: `{ _id, user: { _id, name, phone }, lat, lng, message, status, boundaryId, withinJurisdiction, createdAt }`. `status` is `active` \| `resolved` \| `cancelled`.

Creating an alert: resolves which `PoliceBoundary` (if any) the location falls inside, saves the `SOSAlert`, emits `sos:new` to the `police` socket room, runs the AI trust/spam engine (`assessReport`) and device intelligence, and texts every one of the citizen's `EmergencyContact`s via Twilio (skipped silently if Twilio isn't configured — `smsEnabled` reflects that). Resolving emits `sos:resolved` to `police` and `sos:ack` to the citizen's own room; cancelling records the cancellation against the citizen's trust profile (repeated trigger-then-cancel is a spam signal) and emits `sos:resolved` too.

---

## Emergency Contacts — `/api/contacts`

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| GET | `/` | any | — | `200 [contact, ...]` |
| POST | `/` | any | `{ name, phone, relation? }` | `201 contact` |
| DELETE | `/:id` | any | — | `200 { success: true }` |

`phone` must be E.164 format (e.g. `+919876543210`) — spaces/dashes are stripped before validation. Contacts are scoped to the logged-in user; you can only list/delete your own.

---

## Missing Persons — `/api/missing-persons`

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| POST | `/` | **citizen only** | `{ name, age?, photo?, description?, lastSeenLocation?, lastSeenAt? }` | `201 report` |
| GET | `/?status=active\|found` | any | — | `200 [report, ...]` |
| PATCH | `/:id/found` | reporter or police | — | `200 report` |

A `police`-role account gets `403` on `POST /` — enforced server-side, not just hidden in the UI. `GET /` with no `status` query returns every report regardless of status.

---

## Family & Senior Wards — `/api/wards`

**Citizen-only** router (`requireRole('citizen')` applied to the whole router).

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/` | `{ name, age?, relation?, photo? }` | `201 ward` |
| GET | `/` | — | `200 [ward, ...]` |
| PATCH | `/:id/safe-zone` | `{ lat, lng, radiusMeters }` | `200 ward` |
| PATCH | `/:id/location` | `{ lat, lng }` | `200 ward` |
| DELETE | `/:id` | — | `204` |

`ward` shape: `{ _id, name, age, relation, photo, safeZone, lastLocation, zoneStatus, createdAt }`. `zoneStatus` is computed on every read: `"safe"` (inside radius), `"moderate"` (up to 2× radius), `"danger"` (beyond 2× radius), or `null` if no zone/location set yet. A location update that newly crosses into `"danger"` emits `ward:zoneAlert` to the guardian's own socket room.

---

## Night-Time Safety Intelligence — `/api/safety-intel`

| Method | Path | Auth | Query | Response |
|---|---|---|---|---|
| GET | `/risk` | any | `lat, lng, radiusMeters?` (default 3000) | see below |
| GET | `/zones` | any | — | `200 [{ id, lat, lng, isNight }, ...]` — most recent 200 SOS alerts |
| GET | `/cyber-summary` | **police/admin** | — | see below |

`/risk` blends three components into one score: real historical SOS-alert density by time of day (unchanged from the original formula), nearby `CrimeIncident` risk (reusing the same scoring engine as Crime Intelligence), and a capped contribution for distance to the nearest police jurisdiction boundary. Response:
```json
{
  "riskScore": 33, "riskLevel": "medium", "riskColor": "yellow",
  "isNight": true, "radiusMeters": 3000,
  "alertsConsidered": { "night": 2, "day": 0 },
  "crimeIncidentsConsidered": 4,
  "nearestPoliceBoundary": { "id": "...", "name": "...", "distanceMeters": 1200 },
  "components": { "sosTimeScore": 65, "crimeAreaScore": 12, "boundaryContribution": 8 }
}
```
`riskLevel`/`riskColor` use the same 4-tier scheme as Crime Intelligence: `very_high`/red (≥75), `high`/orange (≥50), `medium`/yellow (≥25), `low`/green. Lighting, crowd density, and weather are deliberately not factored in (no real data source). Nothing here is precomputed or cached — every request recomputes live.

`/cyber-summary` aggregates real logged security signals (never simulated):
```json
{
  "lockedAccounts": { "count": 1, "accounts": [...] },
  "flaggedIps": { "count": 0, "ips": [...] },
  "otpAbuse": { "count": 0, "entries": [...] },
  "newDeviceLogins": { "count": 3, "entries": [...] },
  "torOrDisposableFlags": { "disposableEmailAccounts": 0, "torFlaggedDevices": 0 }
}
```
`flaggedIps` = IPs with ≥10 failed logins across ≥3 distinct accounts in the last 10 minutes (credential-stuffing signal, from `LoginEvent`).

---

## Crime Intelligence — `/api/crime`

| Method | Path | Auth | Body / Query | Response |
|---|---|---|---|---|
| POST | `/report` | any | `{ crimeType, lat, lng, severity?, description?, photos?, videos? }` | `201 { spam, merged, incident, report, trust }` |
| POST | `/merge` | **police** | `{ primaryId, secondaryId }` | `200 incident` — manual force-merge |
| GET | `/incidents?status=&crimeType=` | **police** | — | `200 [incident, ...]` |
| GET | `/heatmap` | any | — | `200 [{ lat, lng, intensity, crimeType, severity }, ...]` — last 90 days |
| GET | `/statistics` / `/dashboard` | **police** | — | `200 { totalReports, uniqueIncidents, duplicateReportsRemoved, spamReportsFiltered, todaysCrimeCount, todaysHotspots, categoryDistribution, mostDangerousAreas, monthlyTrend, recentIncidents }` |
| GET | `/nearby?lat=&lng=&radiusMeters=` | any | — | `200 { riskScore, riskLevel, riskColor, commonCrimeTypes, recentIncidents, safetyRecommendation }` |
| GET | `/incident/:id` | **police** | — | `200 incident` — full detail + witness reports |
| GET | `/patrol-priority?boundaryId=&limit=` | **police/admin** | — | `200 { boundaryId, totalZonesInBoundary, patrolList: [{ rank, lat, lng, label, riskScore, riskLevel, incidentCount }] }` |

Duplicate reports (same type, close location, close in time) auto-merge into one `CrimeIncident` with a corroboration-based confidence score instead of creating a new incident each time. A citizen whose `TrustProfile.restrictionLevel` is `otp_required` must include a valid `otpCode` in the report body or gets `403 { otpRequired: true }`; too many wrong codes returns `423` (mirrors the login lockout). `patrol-priority` returns a **risk-ranked list of areas inside the given jurisdiction**, not a routed/optimized path.

---

## AI Trust & Spam Engine — `/api/trust`

| Method | Path | Auth | Body / Query | Response |
|---|---|---|---|---|
| POST | `/otp/request` | any | — | `200 { message, sent }` |
| GET | `/profiles` | **police/admin** | — | `200 [profile, ...]` sorted lowest-trust-first |
| GET | `/profiles/:userId` | **police/admin** | — | `200 { profile, timeline }` — up to 100 most recent assessments |
| GET | `/reports?classification=&policeDecision=` | **police/admin** | — | `200 [assessment, ...]` |
| PATCH | `/reports/:id/review` | **police/admin** | `{ decision, note? }` | `200 assessment` |
| GET | `/analytics` | **police/admin** | — | `200 { totalReports, verifiedReports, fakeReports, spamReports, blockedAccounts, averageTrustScore, topTrustedCitizens, mostSuspiciousAccounts, dailySpamTrend, weeklySpamTrend, monthlySpamTrend }` |

`decision` is one of `genuine` \| `fake` \| `needs_investigation` \| `accidental_trigger`. A `genuine` review applies a `+5` trust delta and increments `verifiedReports`; a `fake` review applies `-20` (or `-50` if it's their 2nd+ false report) and increments `falseReports` — both recompute `averageResponseAccuracy`. Every SOS/crime-report/intelligence-case submission is auto-scored (this is not a manual-only system) by 9 rule checks (see `docs/Architecture.md` §4) into a `spamConfidence`/`classification`, before any police review ever happens.

---

## Criminal Intelligence Cases — `/api/intelligence-cases`

| Method | Path | Auth | Body / Query | Response |
|---|---|---|---|---|
| POST | `/` | citizen | `{ incidentType, title, description, lat?, lng?, occurredAt?, photos?, videos?, audio?, isAnonymous? }` | `201 case` |
| GET | `/mine` | citizen | — | `200 [case, ...]` — the caller's own submissions |
| POST | `/:id/feedback` | owning citizen | `{ satisfactionRating, responseSpeedRating, issueResolved, officerBehaviorRating, wouldReportAgain, comments? }` | `200 case` — **only after** `status: resolved` |
| GET | `/` | **police/admin** | `?status=&priority=&incidentType=&assignedOfficer=` | `200 [case, ...]` |
| GET | `/officers/list` | **police/admin** | — | `200 [{ _id, name }, ...]` |
| GET | `/:id` | owner or police/admin | — | `200 case` |
| PATCH | `/:id/assign` | **police/admin** | `{ officerId? }` (defaults to self) | `200 case` |
| PATCH | `/:id/verify` | assigned officer | `{ callStatus?, callDurationSeconds?, result, notes? }` | `200 case` |
| PATCH | `/:id/status` | assigned officer | `{ status, notes? }` | `200 case` |
| POST | `/:id/resolve` | assigned officer | `{ summary, actionTaken, suspectArrested?, evidenceCollected?, firRegistered?, citizenSafe?, additionalNotes?, photos?, documents?, firDocument?, officerSignature? }` | `200 case` — locks the case |
| POST | `/:id/reject` | assigned officer/admin | `{ reason? }` | `200 case` |
| GET | `/analytics/officers` | **police/admin** | — | `200 { officers, topPerformers, monthlyPerformance }` |

`incidentType` is one of 11 categories (`suspicious_person`, `drug_activity`, `human_trafficking`, `illegal_weapons`, `theft`, `robbery`, `assault`, `missing_person_info`, `illegal_activities`, `terrorism_related`, `other`) — priority defaults per type (e.g. terrorism/trafficking → `critical`). `caseId` is auto-generated as `CI-<year>-<seq>`. `verify.result` is one of `confirmed` \| `false_information` \| `unable_to_contact` \| `needs_further_investigation`. Status flows `new → under_review → citizen_verified → investigation_started → action_taken → resolved`, or `rejected` at any point — enforced server-side (`canTransition()`), and a resolved/rejected case is fully locked from further edits. `isAnonymous: true` withholds the citizen's identity from the police-facing payload only (their own view always shows it).

---

## Notifications — `/api/notifications`

| Method | Path | Auth | Response |
|---|---|---|---|
| GET | `/` | any | `200 [notification, ...]` — most recent 50 |
| GET | `/unread-count` | any | `200 { count }` |
| PATCH | `/:id/read` | any | `200 notification` |
| PATCH | `/read-all` | any | `200 { message }` |

Persisted (not just a live socket badge) — created for case-accepted, officer-assigned, police-called, investigation-started, action-taken, case-resolved, case-rejected, and feedback-requested events on the intelligence-case workflow.

---

## Police Jurisdiction Boundaries — `/api/boundaries`

| Method | Path | Auth | Body / Query | Response |
|---|---|---|---|---|
| GET | `/?district=&state=` | **police/admin** | — | `200 [boundary, ...]` |
| GET | `/lookup?lat=&lng=` | **police/admin** | — | `200 { withinJurisdiction, boundary, nearest }` |
| GET | `/:id` | **police/admin** | — | `200 boundary` |
| POST | `/` | **admin only** | `{ name, policeStationName, district, state, centerLat, centerLng, radiusKm }` | `201 boundary` |
| PATCH | `/:id` | **admin only** | any of the create fields | `200 boundary` |
| DELETE | `/:id` | **admin only** | — | `204` |

Circle-only jurisdiction (center + radius) — containment is a plain Haversine distance check, no polygon/GIS geometry. `nearest` (only populated when `withinJurisdiction` is `false`) is `{ boundary, distanceMeters }`, used to forward an out-of-jurisdiction report to the closest real station.

---

## Police Identity Verification — `/api/police-verification` (admin only) & `/api/police-registry` (admin only)

The *registration* itself (govt-DB match + face verification) runs at signup time — see `POST /api/auth/signup/police` above. Everything under `/api/police-verification` is the admin-only **review** side:

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/pending` | — | `200 [verification, ...]` |
| GET | `/flagged` | — | `200 [verification, ...]` |
| GET | `/:id` | — | `200 verification` (includes ID card + selfie images) |
| PATCH | `/:id/approve` | — | `200 verification` — the **only** path that ever sets `User.role = 'police'` |
| PATCH | `/:id/reject` | `{ reason? }` | `200 verification` |

`/api/police-registry` is a minimal admin CRUD (`POST /`, `GET /`) over the stand-in "government police database" (`policeId, name, rank, station`) that `signup/police` matches against — not a real government API integration.

---

## AI Safety Assistant — `/api/ai`

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/status` | — | `200 { configured: true }` (always true — no external dependency) |
| POST | `/chat` | `{ messages: [{ role, content }, ...] }` (max 20 turns, last message must be `role: "user"`) | `200 { reply }` |

Free, offline, rule-based keyword matcher (`server/utils/safetyBot.js`) — **not** an LLM call, despite some in-app UI copy still referencing an "ANTHROPIC_API_KEY" (that copy is itself stale/inaccurate). Matches the latest user message against topic keyword groups (contacts, voice/distress, weapon, SOS/emergency, tracking, police, signup) and returns a canned, still genuinely useful reply.

---

## ML Microservice (separate service — not under `/api`)

Base URL: `http://localhost:8000` (`VITE_ML_URL`). Called directly from the browser, bypassing the Node API. Also called server-side (not via HTTP from the browser) during police signup for face verification.

| Method | Path | Body (multipart/form-data) | Response |
|---|---|---|---|
| GET | `/health` | — | `200 { status: "ok" }` |
| POST | `/detect/weapon` | `file` (image) | `200 { detections: [{label, confidence, box}], weapon_detected, weapon_labels }` |
| POST | `/detect/voice` | `file` (audio), `trigger_phrase?` (string) | `200 { transcript, distress_detected, matched_keyword }` |

`weapon_labels` is drawn from stock COCO classes — currently only `knife`/`scissors` count as weapon-relevant (no gun/fire class in the base YOLOv8n model). `trigger_phrase`, when given, is checked against the Whisper transcript **before** the default distress-keyword list, so a citizen's personal Voice SOS phrase always takes priority.

---

## OpenStreetMap Overpass API (external, called directly from the browser)

Not part of this app's own API surface, but load-bearing for the Live Hospital & Police Map (`client/src/services/mapService.js`). Queries hospitals/police stations by radius around a point, with a multi-mirror fallback list and per-attempt timeouts so one slow public mirror can't produce a false "nothing found." No API key required. Results include real name, address (from OSM tags), phone (when tagged), distance, and an estimated travel time (assumed ~30km/h, not a real routing calculation).

---

## Socket.IO Events

Not REST, but part of the same API surface — see `docs/Architecture.md` §3 for the full room/event table (`sos:new`, `sos:location`, `sos:resolved`, `sos:ack`, `ward:zoneAlert`, `intelligence-case:new/updated/feedback`, `notification:new`, `crime:incident-created/updated`, `trust:report-assessed`).
