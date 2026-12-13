# Deploying Guardian AI (free tier)

Frontend on **Vercel**, backend on **Render**, database on **MongoDB Atlas**.
The AI service (Whisper, YOLO, MiniLM) needs 2 GB+ RAM, so it is **not** part of the free setup.
Without it, voice-phrase SOS, weapon/voice upload analysis and ML duplicate-matching are unavailable;
SOS button, shake SOS, email alerts, maps, crime reports and the police dashboard all work.

## 1. Database - MongoDB Atlas
1. Create a free **M0** cluster at https://cloud.mongodb.com.
2. Database Access: create a user with a password.
3. Network Access: add `0.0.0.0/0` (Render's free IPs change).
4. Copy the connection string (`mongodb+srv://...`) and add the database name, e.g. `.../guardian-ai`.

## 2. Backend - Render
1. https://render.com -> New -> **Blueprint** -> select this repo (uses `render.yaml`), or create a Web Service
   with root directory `server`, build `npm install`, start `npm start`.
2. Set the secret variables: `MONGO_URI`, `SMTP_USER`, `SMTP_PASS` (Gmail App Password), `SMTP_FROM`,
   and `CLIENT_URL` (fill in after step 3).
3. Deploy and note the URL, e.g. `https://guardian-ai-api.onrender.com`. Check `/api/health`.
   (Free services sleep after ~15 min idle; the first request takes ~30-60 s.)

## 3. Frontend - Vercel
1. https://vercel.com -> Add New Project -> import this repo, **Root Directory: `client`**, framework Vite.
2. Environment variables:
   - `VITE_API_URL` = `https://<render-url>/api`
   - `VITE_SOCKET_URL` = `https://<render-url>`
   - leave `VITE_ML_URL` **unset** (voice SOS then stays idle)
3. Deploy, then copy the Vercel URL into Render's `CLIENT_URL` (no trailing slash) and redeploy the backend.

## 4. Create an admin / test
Run once against Atlas: `MONGO_URI=<atlas-uri> node server/scripts/createAdmin.js`. Then sign up a citizen,
add an emergency contact with an email, and press SOS.

## Optional: AI service
Deploy `ml/` on a host with 2 GB+ RAM (e.g. a paid Render instance or a VPS), set
`ML_ALLOWED_ORIGINS=https://<vercel-url>` there, and set `VITE_ML_URL` in Vercel to its URL.
