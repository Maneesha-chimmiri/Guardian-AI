const { verifyToken } = require('../config/jwt');
const SOSAlert = require('../models/SOSAlert');

// Minimal socket.io setup: just handles room membership so controllers can
// emit to `police` (all police officers) or `user:<id>` (a specific citizen).
const initSockets = (io) => {
  io.on('connection', (socket) => {
    const token =
      socket.handshake.auth?.token || socket.handshake.query?.token;

    if (!token) {
      // No token provided - keep the connection open but join no rooms.
      return;
    }

    let decoded;
    try {
      decoded = verifyToken(token);
    } catch (err) {
      // Invalid/expired token - allow the connection but don't join any room.
      return;
    }

    socket.userId = decoded.id;
    socket.role = decoded.role;

    if (decoded.role === 'police') {
      socket.join('police');
    } else {
      socket.join(`user:${decoded.id}`);
    }

    // While a citizen has an active SOS alert, their client streams position
    // updates here so police see the live location instead of the single
    // point captured when the alert was first triggered.
    socket.on('sos:location', async ({ lat, lng } = {}) => {
      if (socket.role === 'police' || lat === undefined || lng === undefined) {
        return;
      }

      const alert = await SOSAlert.findOneAndUpdate(
        { user: socket.userId, status: 'active' },
        { lat, lng },
        { new: true, sort: { createdAt: -1 } }
      );

      if (alert) {
        io.to('police').emit('sos:location', { alertId: alert._id, lat, lng });
      }
    });

    socket.on('disconnect', () => {
      // Nothing to clean up - socket.io removes room membership automatically.
    });
  });
};

module.exports = initSockets;
