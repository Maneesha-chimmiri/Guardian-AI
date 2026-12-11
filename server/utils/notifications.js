// Persisted citizen notifications (Feature 6/11). Creates the record AND
// emits over the existing `user:<id>` socket room convention already used
// for sos:ack (see server/sockets/index.js) - no new room type needed.
const Notification = require('../models/Notification');

const notifyCitizen = async (io, userId, type, { title, message, caseId }) => {
  const notification = await Notification.create({ userId, type, title, message, caseId });

  if (io) {
    io.to(`user:${userId}`).emit('notification:new', {
      _id: notification._id,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      caseId: notification.caseId,
      read: notification.read,
      createdAt: notification.createdAt,
    });
  }

  return notification;
};

module.exports = { notifyCitizen };
