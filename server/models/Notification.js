const mongoose = require('mongoose');

// Persisted citizen notifications (Feature 6/11 of the Criminal Intelligence
// workflow). The pre-existing client hook (useNotifications.js) only ever
// drove a live, non-persisted Socket.IO badge counter - this is the first
// real notification record in the app.
const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: {
      type: String,
      enum: [
        'case_accepted',
        'officer_assigned',
        'police_called',
        'investigation_started',
        'action_taken',
        'case_resolved',
        'case_rejected',
        'feedback_requested',
      ],
      required: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    caseId: { type: mongoose.Schema.Types.ObjectId, ref: 'IntelligenceCase' },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
