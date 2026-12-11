const express = require('express');
const { getAreaRisk, getRiskZones } = require('../controllers/safetyIntelController');
const { getCyberSummary } = require('../controllers/cyberIntelController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

router.get('/risk', getAreaRisk);
router.get('/zones', getRiskZones);
router.get('/cyber-summary', requireRole('police', 'admin'), getCyberSummary);

module.exports = router;
