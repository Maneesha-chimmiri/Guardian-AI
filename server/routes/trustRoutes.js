const express = require('express');
const {
  getProfiles,
  getProfileDetail,
  getReports,
  reviewReport,
  getAnalytics,
  requestOtp,
} = require('../controllers/trustController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

router.post('/otp/request', requestOtp);

router.get('/profiles', requireRole('police', 'admin'), getProfiles);
router.get('/profiles/:userId', requireRole('police', 'admin'), getProfileDetail);
router.get('/reports', requireRole('police', 'admin'), getReports);
router.patch('/reports/:id/review', requireRole('police', 'admin'), reviewReport);
router.get('/analytics', requireRole('police', 'admin'), getAnalytics);

module.exports = router;
