# Guardian AI - Deployment Guide

Guardian AI has four parts, and **Vercel hosts only the frontend**:

| Part | Host | Why |
|---|---|---|
| React + Vite frontend (`client/`) | **Vercel** | Static site - ideal for Vercel |
| Express + Socket.IO API (`server/`) | **Render** (or Railway/Fly) | Needs a long-running server and persistent WebSockets, which Vercel serverless functions do not provide |
| Database | **MongoDB Atlas** (free M0) | Managed MongoDB |
| Python AI service (`ml/`) | **Not deployed in the free setup** | Whisper + YOLOv8 + MiniLM need ~2 GB+ RAM |

> Without the AI service the following are unavailable online: voice-phrase SOS, AI voice analysis,
> weapon (knife/scissors) detection and ML duplicate-crime matching. Everything else (login, SOS button,
> shake SOS, email alerts, maps, crime reports, police dashboard) works.

---

## 1. MongoDB Atlas
1. Sign up at https://cloud.mongodb.com and create a free **M0** cluster.
2. **Database Access** -> add a database user (username + password).
3. **Network Access** -> add `0.0.0.0/0` (Render's outgoing IPs are not fixed).
4. **Connect -> Drivers** -> copy the `mongodb+srv://...` string. Insert your password and the
   database name before the `?`: `mongodb+srv://USER:PASS@cluster0.xxxx.mongodb.net/guardian-ai?retryWrites=true&w=majority`
   (special characters in the password must be URL-encoded).

## 2. Backend on Render
Requirements: Node 18+, a start command (`npm start`), and the environment variables below.

1. Push this repo to GitHub.
2. https://render.com -> **New -> Blueprint** -> pick the repo (reads `render.yaml`).
   Manual alternative: **New -> Web Service**, Root Directory `server`, Build `npm install`, Start `npm start`,
   Health Check Path `/api/health`.
3. Environment variables (set in Render -> service -> *Environment*):

| Variable | Value |
|---|---|
| `MONGO_URI` | Atlas connection string from step 1 |
| `JWT_SECRET` | long random string (Blueprint generates one) |
| `JWT_EXPIRES_IN` / `JWT_POLICE_EXPIRES_IN` | `7d` / `12h` |
| `CLIENT_URL` | your Vercel URL, e.g. `https://guardian-ai.vercel.app` - no trailing slash needed; several origins can be comma-separated |
| `TRUST_PROXY` | `1` (required behind Render's proxy so rate limits use real client IPs) |
| `SMTP_HOST` / `SMTP_PORT` | `smtp.gmail.com` / `587` |
| `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | sender Gmail + its 16-character **App Password** (Google Account -> Security -> 2-Step Verification -> App passwords) |
| `SOS_TIMEZONE` | `Asia/Kolkata` |
| `TWILIO_*` | leave unset (SMS is optional and paid) |

4. Deploy and note the URL, e.g. `https://guardian-ai-api.onrender.com`.
   Open `<url>/api/health` - expect `{"status":"ok","dbConnected":true}`.
5. Free instances sleep after ~15 minutes idle; the first request then takes 30-60 s.

Never put these values in the frontend or commit them: `server/.env` is git-ignored.

## 3. Frontend on Vercel
1. Create an account at https://vercel.com (sign in with GitHub) and authorise access to the repo.
2. **Add New -> Project** -> import the repository.
3. Project settings:

| Setting | Value |
|---|---|
| Framework Preset | Vite |
| **Root Directory** | `client` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Install Command | `npm install` |

   (`client/vercel.json` already sets these and adds the SPA rewrite so refreshing `/sos`, `/police-dashboard` etc. works.)
4. **Environment Variables** (Project -> Settings -> Environment Variables, for Production and Preview):

| Variable | Value |
|---|---|
| `VITE_API_URL` | `https://<render-url>/api` (must end with `/api`) |
| `VITE_SOCKET_URL` | `https://<render-url>` (no `/api`) |
| `VITE_ML_URL` | **leave unset** unless an AI service is actually hosted (voice SOS then stays idle) |

   `VITE_*` values are embedded in the public JavaScript bundle - never put secrets in them.
5. **Deploy.** Vite reads these variables at *build* time, so after changing any of them you must **Redeploy**.

## 4. Connect frontend and backend
1. Copy the Vercel production URL.
2. Set it as `CLIENT_URL` on Render and redeploy the backend (needed for CORS and Socket.IO).
3. Make sure `VITE_API_URL` / `VITE_SOCKET_URL` on Vercel point to the Render URL, then redeploy the frontend.

## 5. Create an admin account (once)
`MONGO_URI="<atlas-uri>" node server/scripts/createAdmin.js` from your computer.

## 6. Test
1. `<render-url>/api/health` returns `ok` and `dbConnected: true`.
2. Open the Vercel URL, register a citizen, log in.
3. Refresh a nested page such as `/sos` - it must not 404.
4. Add an emergency contact with a real email, press **SOS**: the toast reports how many contacts were emailed;
   check the contact's inbox (and Spam).
5. Log in as police in another browser: the alert appears on the map in real time.

## 7. Troubleshooting
| Symptom | Cause / fix |
|---|---|
| Browser console: *blocked by CORS policy* | `CLIENT_URL` on Render does not match the Vercel URL; fix and redeploy the backend |
| Requests go to `/undefined/...` or the Vercel domain | `VITE_API_URL` not set at build time - set it and **Redeploy** |
| Login/signup returns 429 for everyone | `TRUST_PROXY=1` missing on Render |
| First request very slow | Free Render instance was asleep |
| `/api/health` shows `dbConnected:false` | Wrong `MONGO_URI`, password not URL-encoded, or Atlas Network Access missing `0.0.0.0/0` |
| Live police alerts don't update | `VITE_SOCKET_URL` wrong (must be the backend root URL) or CORS mismatch |
| Email not received | Check Spam; verify `SMTP_PASS` is an App Password (535 error in Render logs = rejected login) |
| Voice SOS / AI page errors | Expected - the AI service is not deployed (see top of this guide) |

## Optional: deploy the AI service
Host `ml/` on a machine with 2 GB+ RAM (`pip install -r ml/requirements.txt`,
`uvicorn app:app --host 0.0.0.0 --port $PORT`). Set `ML_ALLOWED_ORIGINS=https://<vercel-url>` there and
`VITE_ML_URL=https://<ml-url>` on Vercel, then redeploy the frontend.
