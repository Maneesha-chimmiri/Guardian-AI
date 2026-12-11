const express = require('express');
const {
  createCase,
  getOfficersList,
  getCases,
  getMyCases,
  getCaseById,
  assignCase,
  verifyCase,
  updateStatus,
  resolveCase,
  rejectCase,
  submitFeedback,
  getOfficerAnalytics,
} = require('../controllers/intelligenceCaseController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

router.post('/', createCase);
router.get('/mine', getMyCases);
router.post('/:id/feedback', submitFeedback);

router.get('/', requireRole('police', 'admin'), getCases);
router.get('/analytics/officers', requireRole('police', 'admin'), getOfficerAnalytics);
router.get('/officers/list', requireRole('police', 'admin'), getOfficersList);
router.get('/:id', getCaseById); // ownership/role check happens inside the controller
router.patch('/:id/assign', requireRole('police', 'admin'), assignCase);
router.patch('/:id/verify', requireRole('police', 'admin'), verifyCase);
router.patch('/:id/status', requireRole('police', 'admin'), updateStatus);
router.post('/:id/resolve', requireRole('police', 'admin'), resolveCase);
router.post('/:id/reject', requireRole('police', 'admin'), rejectCase);

module.exports = router;
