const Notification = require('../models/Notification');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

// GET /api/notifications (own)
const getNotifications = catchAsync(async (req, res) => {
  const notifications = await Notification.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(50);
  res.status(200).json(notifications);
});

// GET /api/notifications/unread-count
const getUnreadCount = catchAsync(async (req, res) => {
  const count = await Notification.countDocuments({ userId: req.user.id, read: false });
  res.status(200).json({ count });
});

// PATCH /api/notifications/:id/read
const markRead = catchAsync(async (req, res, next) => {
  const notification = await Notification.findOne({ _id: req.params.id, userId: req.user.id });
  if (!notification) {
    return next(new AppError('Notification not found', 404));
  }
  notification.read = true;
  await notification.save();
  res.status(200).json(notification);
});

// PATCH /api/notifications/read-all
const markAllRead = catchAsync(async (req, res) => {
  await Notification.updateMany({ userId: req.user.id, read: false }, { read: true });
  res.status(200).json({ message: 'All notifications marked as read' });
});

module.exports = { getNotifications, getUnreadCount, markRead, markAllRead };
