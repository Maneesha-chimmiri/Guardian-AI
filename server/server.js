require('dotenv').config();

const express = require('express');
const http = require('http');
const cors = require('cors');
const morgan = require('morgan');
const { Server } = require('socket.io');

const mongoose = require('mongoose');
const connectDB = require('./config/db');
const initSockets = require('./sockets');
const errorHandler = require('./middleware/errorHandler');
const { rateLimiter } = require('./middleware/rateLimiter');

const authRoutes = require('./routes/authRoutes');
const sosRoutes = require('./routes/sosRoutes');
const contactRoutes = require('./routes/contactRoutes');
const aiRoutes = require('./routes/aiRoutes');
const wardRoutes = require('./routes/wardRoutes');
const missingPersonRoutes = require('./routes/missingPersonRoutes');
const safetyIntelRoutes = require('./routes/safetyIntelRoutes');
const crimeRoutes = require('./routes/crimeRoutes');
const policeVerificationRoutes = require('./routes/policeVerificationRoutes');
const policeRegistryRoutes = require('./routes/policeRegistryRoutes');
const trustRoutes = require('./routes/trustRoutes');
const intelligenceCaseRoutes = require('./routes/intelligenceCaseRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const boundaryRoutes = require('./routes/boundaryRoutes');

const app = express();
const server = http.createServer(app);

// Behind a reverse proxy (Render, Heroku...) req.ip would be the proxy's address
// for every visitor, collapsing all rate limits and device checks into one bucket.
// Set TRUST_PROXY=1 in production so Express reads the real client IP.
if (process.env.TRUST_PROXY) {
  const tp = Number(process.env.TRUST_PROXY);
  app.set('trust proxy', Number.isNaN(tp) ? process.env.TRUST_PROXY : tp);
}

// CLIENT_URL may hold several comma-separated origins (e.g. production + preview
// deployments). Trailing slashes are ignored so "https://x.vercel.app/" still matches.
const allowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const corsOrigin = (origin, cb) => {
  // no Origin header = same-origin / curl / health checks
  if (!origin || allowedOrigins.includes(origin.replace(/\/+$/, ''))) return cb(null, true);
  return cb(null, false);
};

const io = new Server(server, {
  cors: {
    origin: corsOrigin,
    credentials: true,
  },
});

app.set('io', io);

app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
  })
);
app.use(express.json({ limit: '5mb' }));
app.use(morgan('dev'));

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok', dbConnected: mongoose.connection.readyState === 1 });
});

app.use('/api/auth/login', rateLimiter({ windowMs: 10 * 60 * 1000, max: 10 }));
app.use('/api/auth/signup', rateLimiter({ windowMs: 60 * 60 * 1000, max: 5 }));
app.use('/api/auth/signup/police', rateLimiter({ windowMs: 60 * 60 * 1000, max: 3 }));
app.use('/api/trust/otp/request', rateLimiter({ windowMs: 10 * 60 * 1000, max: 3 }));
app.use('/api/auth', authRoutes);
app.use('/api/sos', sosRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/wards', wardRoutes);
app.use('/api/missing-persons', missingPersonRoutes);
app.use('/api/safety-intel', safetyIntelRoutes);
app.use('/api/crime', crimeRoutes);
app.use('/api/police-verification', policeVerificationRoutes);
app.use('/api/police-registry', policeRegistryRoutes);
app.use('/api/trust', trustRoutes);
app.use('/api/intelligence-cases', intelligenceCaseRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/boundaries', boundaryRoutes);

app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

app.use(errorHandler);

initSockets(io);

const PORT = process.env.PORT || 5000;

// Connect to MongoDB in the background so the HTTP/Socket.io server can
// start listening immediately - a slow/unavailable Mongo instance shouldn't
// block the API from coming up (e.g. /api/health stays reachable).
connectDB().catch(() => {
  console.error('[server] Starting without a database connection. Fix MONGO_URI and restart.');
});

server.listen(PORT, () => {
  console.log(`[server] Guardian AI backend listening on port ${PORT}`);
});

module.exports = { app, server, io };
