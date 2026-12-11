# GuardianAI — Database Design

MongoDB via Mongoose. **17 collections**, all linked back to `User` by `ObjectId` reference (no native foreign keys — relationships are enforced in application code and resolved with `.populate()`).

---

## 1. Entity Relationship Overview

```
                                   ┌───────────────────────┐
                                   │         User            │
                                   │ (citizen|police|admin)   │
                                   └───────────┬─────────────┘
        ┌──────────┬──────────┬───────┼───────┬──────────┬──────────────┬──────────────┐
        ▼          ▼          ▼       ▼       ▼          ▼              ▼              ▼
   ┌─────────┐┌──────────┐┌───────┐┌──────┐┌───────────┐┌────────────┐┌─────────────┐┌───────────┐
   │ SOSAlert  ││Emergency  ││ Ward   ││Missing││Intelligence││TrustProfile ││DeviceProfile ││LoginEvent  │
   │           ││Contact    ││        ││Person ││Case        ││             ││              ││            │
   └─────┬─────┘└──────────┘└───────┘└──────┘└─────┬──────┘└─────────────┘└─────────────┘└───────────┘
         │                                            │
         │ tagged with                                │ generates
         ▼                                            ▼
   ┌──────────────┐                             ┌──────────────┐
   │PoliceBoundary  │                             │ Notification   │
   └──────────────┘                             └──────────────┘

   ┌────────────────────────────────────────────────────────────────┐
   │  Crime reporting cluster (independent of the tree above)         │
   │  CrimeIncident ◀── IncidentReport (reportedBy: User)             │
   └────────────────────────────────────────────────────────────────┘

   ┌────────────────────────────────────────────────────────────────┐
   │  AI trust/spam engine (reads/writes across everything above)      │
   │  ReportAssessment (per SOS/crime_report/intelligence_case submission,│
   │    reporterId: User) ── feeds ──▶ TrustProfile (per citizen)       │
   │  Otp (per verification code, userId: User)                        │
   └────────────────────────────────────────────────────────────────┘

   ┌────────────────────────────────────────────────────────────────┐
   │  Police identity verification (independent of the tree above)     │
   │  PoliceRegistry (govt-DB stand-in) ◀ matched-against by            │
   │  PoliceVerification (officerId: User, one per registration attempt)│
   └────────────────────────────────────────────────────────────────┘
```

- A `User` can have many `SOSAlert`, `EmergencyContact`, `Ward`, `MissingPersonReport`, and `IntelligenceCase` documents.
- `police`/`admin`-role users don't own most of these — they read across all citizens' documents (via role-gated routes) and update status fields (resolve an alert, mark a case found, advance an intelligence case).
- The **AI trust/spam engine** cuts across everything: any SOS, crime report, or intelligence case submission produces one `ReportAssessment`, which in turn updates that citizen's single `TrustProfile`.
- **Police jurisdiction boundaries** and **crime reporting** are separate subsystems that a `SOSAlert` and a police-review workflow each touch, respectively, but don't otherwise interconnect.

---

## 2. Collections

### `User`
| Field | Type | Notes |
|---|---|---|
| `name` | String | required |
| `email` | String | required, unique, lowercased, trimmed |
| `password` | String | required — bcrypt-hashed in a `pre('save')` hook, never stored/returned in plaintext |
| `role` | String enum | `citizen` \| `police` \| `admin`, default `citizen` — only ever becomes `police` via admin approval of a `PoliceVerification` |
| `phone` | String | optional |
| `sosPhrase` | String | default `"help me"` — the citizen's personal Voice SOS trigger phrase |
| `failedLoginAttempts` | Number | default 0 — brute-force counter, resets on success |
| `lockedUntil` | Date | set once `failedLoginAttempts` hits the threshold (15-minute lock) |
| `lastLoginAt` | Date | — |
| `isDisposableEmail` | Boolean | default false — best-effort flag set at signup against a hand-curated domain list, never blocks signup |
| `timestamps` | — | `createdAt`, `updatedAt` |

**Indexes:** unique index on `email`.

---

### `SOSAlert`
| Field | Type | Notes |
|---|---|---|
| `user` | ObjectId → `User` | required |
| `lat`, `lng` | Number | required — updated live via `sos:location` socket event while active |
| `message` | String | default `"Emergency SOS triggered"` |
| `status` | String enum | `active` \| `resolved` \| `cancelled`, default `active` |
| `resolvedAt` / `cancelledAt` | Date | set on the corresponding transition |
| `boundaryId` | ObjectId → `PoliceBoundary` | null if outside every jurisdiction |
| `withinJurisdiction` | Boolean | default false |
| `timestamps` | — | `createdAt`, `updatedAt` |

**Used by:** SOS Emergency Alerts (manual/voice/shake), Live Police Dashboard, Night-Time Safety Intelligence, Police Jurisdiction Boundaries, the AI trust/spam engine.

---

### `EmergencyContact`
| Field | Type | Notes |
|---|---|---|
| `user` | ObjectId → `User` | required — the citizen who owns this contact |
| `name` | String | required |
| `phone` | String | required — texted via Twilio when the owning user triggers an SOS |
| `relation` | String | optional |

---

### `MissingPersonReport`
| Field | Type | Notes |
|---|---|---|
| `reportedBy` | ObjectId → `User` | required — must be a `citizen`; server rejects (403) if a `police` account attempts to create one |
| `name` | String | required |
| `age`, `photo`, `description` | — | optional |
| `lastSeenLocation.lat/lng` | Number | optional |
| `lastSeenAt` | Date | optional |
| `status` | String enum | `active` \| `found`, default `active` |
| `foundAt` | Date | set when marked found |

---

### `Ward`
| Field | Type | Notes |
|---|---|---|
| `guardian` | ObjectId → `User` | required — the citizen monitoring this ward |
| `name`, `age`, `relation`, `photo` | — | optional except `name` |
| `safeZone.lat/lng/radiusMeters` | Number | the geofence center + radius |
| `lastLocation.lat/lng/updatedAt` | Number / Date | most recent known position |

**Used by:** Family & Senior Safe Zones. `zoneStatus` (safe/moderate/danger) is computed on every read, not stored.

---

### `CrimeIncident`
| Field | Type | Notes |
|---|---|---|
| `crimeType` | String enum | `theft` \| `robbery` \| `assault` \| `harassment` \| `missing_person` \| `sos_emergency` \| `other` |
| `lat`, `lng` | Number | required |
| `severity` | String enum | `low` \| `medium` \| `high` \| `critical`, default `medium` |
| `riskScore` | Number | default 0 — computed by `utils/crimeRisk.js` |
| `status` | String enum | `pending` \| `verified` \| `resolved` \| `false_report` |
| `reportCount`, `spamCount` | Number | how many witness reports merged in vs. were flagged spam |
| `representativeDescription` | String | — |
| `firstReportedAt` / `lastReportedAt` | Date | — |

**Indexes:** compound `{crimeType, lat, lng}` — a plain index, not `2dsphere` (see Known Limitations).

**Used by:** Crime Intelligence reporting/heatmap/dashboard, blended Night Safety scoring, Patrol Priority.

---

### `IncidentReport`
| Field | Type | Notes |
|---|---|---|
| `incident` | ObjectId → `CrimeIncident` | optional — unlinked if the submission was flagged spam with no incident to attach to |
| `reportedBy` | ObjectId → `User` | optional |
| `description`, `photos`, `videos` | — | optional |
| `lat`, `lng` | Number | required |
| `similarityScore` | Number | ML text-similarity score vs. the incident it merged into |
| `distanceFromIncident` | Number | meters |
| `isSpam` | Boolean | default false |

**Used by:** the individual raw witness report behind every merged `CrimeIncident`.

---

### `IntelligenceCase`
| Field | Type | Notes |
|---|---|---|
| `caseId` | String | auto-generated, unique, `CI-<year>-<seq>` |
| `reportedBy` | ObjectId → `User` | required |
| `isAnonymous` | Boolean | withholds identity from the police-facing payload only |
| `incidentType` | String enum | 11 categories (suspicious person, drug activity, human trafficking, illegal weapons, theft, robbery, assault, missing-person info, illegal activities, terrorism-related, other) |
| `title`, `description` | String | required |
| `lat`, `lng`, `occurredAt` | — | optional |
| `photos`, `videos`, `audio` | [String] | evidence |
| `priority` | String enum | `low` \| `medium` \| `high` \| `critical` — defaulted per incident type |
| `status` | String enum | `new` → `under_review` → `citizen_verified` → `investigation_started` → `action_taken` → `resolved`, or `rejected` |
| `assignedOfficer`, `assignedAt` | — | — |
| `verification.{callStatus,callDurationSeconds,result,notes,verifiedBy,verifiedAt}` | — | the phone-verification step |
| `resolution.{summary,actionTaken,suspectArrested,evidenceCollected,firRegistered,citizenSafe,additionalNotes,photos,documents,firDocument,officerSignature,resolvedBy,resolvedAt}` | — | required before a case can be marked resolved; locks the case afterward |
| `rejection.{reason,rejectedBy,rejectedAt}` | — | — |
| `feedback.{satisfactionRating,responseSpeedRating,issueResolved,officerBehaviorRating,wouldReportAgain,comments,submittedAt}` | — | citizen-only, only once resolved |
| `timeline` | [{status, at, officer, notes}] | one entry per transition |
| `aiConfidence`, `trustScoreAtSubmission` | Number | populated from the shared trust/spam engine |

**Used by:** the full Criminal Intelligence case workflow (submission → investigation → resolution → citizen feedback → officer analytics).

---

### `Notification`
| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId → `User` | required |
| `type` | String enum | `case_accepted` \| `officer_assigned` \| `police_called` \| `investigation_started` \| `action_taken` \| `case_resolved` \| `case_rejected` \| `feedback_requested` |
| `title`, `message` | String | required |
| `caseId` | ObjectId → `IntelligenceCase` | — |
| `read` | Boolean | default false |

**Indexes:** `{userId, createdAt: -1}`.

---

### `TrustProfile`
| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId → `User` | required, unique — one per citizen |
| `trustScore` | Number | default 100, clamped [0,100] |
| `totalReports`, `verifiedReports`, `falseReports`, `cancelledReports`, `spamReports`, `sosTriggerCount` | Number | running counters |
| `averageResponseAccuracy` | Number | % of police-reviewed reports marked genuine |
| `restrictionLevel` | String enum | `none` \| `otp_required` \| `rate_limited` \| `review_mode`, driven by `trustScore` thresholds |
| `lastReportAt` | Date | — |
| `lastReportLocation.lat/lng` | Number | feeds the impossible-travel-speed rule |
| `lastReportBoundaryId` | ObjectId → `PoliceBoundary` | feeds the jurisdiction-hopping rule |

---

### `ReportAssessment`
| Field | Type | Notes |
|---|---|---|
| `reporterId` | ObjectId → `User` | required |
| `sourceType` | String enum | `sos` \| `crime_report` \| `intelligence_case` |
| `sourceId` | ObjectId | the SOSAlert/IncidentReport/IntelligenceCase this assessment is for (untyped ref — deliberately decoupled) |
| `lat`, `lng`, `timestamp`, `deviceId`, `ipAddress` | — | submission context |
| `trustScoreAtSubmission`, `evidenceScore`, `locationConsistencyScore`, `historyScore`, `spamConfidence`, `authenticityScore` | Number | AI Decision Engine components, 0-100 each |
| `classification` | String enum | `genuine` \| `suspicious` \| `possible_spam` \| `confirmed_fake` |
| `spamFlags` | [String] | which of the 9 rules triggered (e.g. `velocity`, `impossible_movement`, `jurisdiction_hopping`) |
| `policeDecision`, `policeNote`, `reviewedBy`, `reviewedAt` | — | the human-in-the-loop review, feeds back into `TrustProfile` |
| `features.{reportFrequency,gpsDistanceFromLast,minutesSinceLastReport,fakeHistoryCount}` | — | raw feature snapshot, ML-ready for a future trained classifier |

**Indexes:** `{reporterId, createdAt: -1}`.

---

### `DeviceProfile`
| Field | Type | Notes |
|---|---|---|
| `deviceId` | String | required, unique — client-generated fingerprint |
| `userIds` | [ObjectId → `User`] | every account seen from this device |
| `ipAddresses` | [String] | — |
| `userAgent` | String | — |
| `flagged` | Boolean | true once `flagReasons` is non-empty |
| `flagReasons` | [String] | `multiple_accounts`, `possible_tor_exit_node` |

---

### `Otp`
| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId → `User` | required |
| `codeHash` | String | bcrypt-hashed 6-digit code |
| `purpose` | String | default `crime_report` |
| `expiresAt` | Date | 5-minute TTL |
| `consumed`, `consumedAt` | — | — |
| `attempts` | Number | default 0 |
| `lockedUntil` | Date | set after 5 wrong attempts (mirrors `User`'s login lockout) |

---

### `PoliceRegistry`
| Field | Type | Notes |
|---|---|---|
| `policeId` | String | required, unique |
| `name`, `rank`, `station` | String | required |
| `active` | Boolean | default true |

Stand-in for a real government police officer database — the only thing `signup/police` matches new registrations against.

---

### `PoliceVerification`
| Field | Type | Notes |
|---|---|---|
| `officerId` | ObjectId → `User` | required |
| `policeId`, `name`, `rank`, `station`, `officialEmail`, `mobile`, `aadhaar?` | — | submitted registration details |
| `idCardImage`, `selfieImage` | String | base64/data URL |
| `verificationStatus` | String enum | `pending` \| `verified` \| `rejected` — outcome of the automated govt-DB + face-match pipeline |
| `verificationScore`, `faceMatchScore` | Number | 0-100 |
| `adminApproval` | String enum | `pending` \| `approved` \| `rejected` — the human gate; **only `approved` ever promotes `User.role` to `police`** |
| `adminNote`, `reviewedBy`, `reviewedAt` | — | — |
| `flagged`, `flagReasons` | — | fraud pre-check flags (duplicate policeId/mobile/email/aadhaar) |

**Indexes:** partial unique index on `policeId` where `adminApproval: 'approved'` — two approved officers can never share a Police ID, but pending/rejected duplicates are still allowed to exist (so they can be reviewed, not silently fail).

---

### `PoliceBoundary`
| Field | Type | Notes |
|---|---|---|
| `name`, `policeStationName`, `district`, `state` | String | required |
| `centerLat`, `centerLng`, `radiusKm` | Number | required — circle-only jurisdiction, no polygon shapes |
| `createdBy` | ObjectId → `User` | the admin who created it |

---

### `LoginEvent`
| Field | Type | Notes |
|---|---|---|
| `email` | String | required |
| `userId` | ObjectId → `User` | absent if the email matched no account |
| `ip` | String | — |
| `success` | Boolean | required |
| `deviceId` | String | — |
| `newDeviceForAccount` | Boolean | default false — account-takeover signal |
| `createdAt` | Date | **TTL-indexed, auto-purged after 30 days** |

**Indexes:** `{ip, createdAt: -1}`, `{userId, createdAt: -1}`. One document per login *attempt* (success or failure) — backs per-IP credential-stuffing detection and new-device-login flagging.

---

## 3. Design Notes

- **No formal foreign keys** — MongoDB doesn't enforce them. Every `ObjectId` reference above is resolved at read time with Mongoose `.populate()`.
- **Nothing is soft-deleted** — status enums (`active`/`resolved`/`cancelled`, `pending`/`verified`/`resolved`/`false_report`, etc.) are used instead of deletion, preserving history for risk scoring and analytics.
- **Risk scores are never persisted long-term** — Night-Time Safety and Crime Intelligence both compute scores live on every request from raw `SOSAlert`/`CrimeIncident` documents (`CrimeIncident.riskScore` is the one exception — cached on the incident itself and recomputed on merge, not derived fresh per request).
- **The AI trust/spam engine is fully decoupled from what it's scoring** — `ReportAssessment` uses `sourceType` + an untyped `sourceId` rather than three separate typed refs, so adding a fourth reportable thing in the future needs no schema change to this collection.
- **Passwords and OTP codes** are the only fields with pre-save hashing (bcrypt); every other write is a direct field set.

---

## 4. Known Limitations (honest, not aspirational)

- **No geospatial indexing anywhere.** Every `lat`/`lng` pair in this schema (`SOSAlert`, `CrimeIncident`, `IntelligenceCase`, `MissingPersonReport`, `Ward`, `PoliceBoundary`, `TrustProfile`, `ReportAssessment`) is a plain `Number`, not a GeoJSON `Point`. All distance/containment logic is computed in application code (`utils/geo.js`'s Haversine formula) rather than a MongoDB `2dsphere` index + `$near`/`$geoWithin` query. Fine at hackathon/demo scale; would need proper geospatial indexes before handling a real city's data volume.
- **Police jurisdiction boundaries are circles only** — `PoliceBoundary` has no polygon/multi-point shape, and "point-in-boundary" is a plain distance-vs-radius check, not real GIS geometry.
- **No pagination** on most list endpoints — `GET /api/sos`, `GET /api/missing-persons`, etc. return every matching document in one response (some, like `GET /api/intelligence-cases` and `GET /api/crime/incidents`, do cap at 200 results, but that's a hard limit, not real pagination).
- **`LoginEvent` is the only collection with a TTL/auto-purge index** — every other collection grows unbounded; there's no data-retention policy elsewhere.
- **No compound indexes** beyond what's listed above per collection — several status-filtered queries (e.g. `MissingPersonReport` by `status`) would benefit from one once data volume grows.
