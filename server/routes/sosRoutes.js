const express = require('express');
const {
  createAlert,
  getActiveAlerts,
  getMyAlerts,
  resolveAlert,
  cancelAlert,
} = require('../controllers/sosController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.post('/', requireAuth, createAlert);
router.get('/', requireAuth, requireRole('police'), getActiveAlerts);
router.get('/mine', requireAuth, getMyAlerts);
router.patch('/:id/resolve', requireAuth, requireRole('police'), resolveAlert);
router.patch('/:id/cancel', requireAuth, cancelAlert);

module.exports = router;
