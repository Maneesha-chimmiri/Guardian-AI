const express = require('express');
const {
  createReport,
  mergeIncidents,
  getIncidents,
  getHeatmap,
  getStatistics,
  getDashboard,
  getNearby,
  getIncidentById,
  getPatrolPriority,
} = require('../controllers/crimeController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

router.post('/report', createReport);
router.get('/heatmap', getHeatmap);
router.get('/nearby', getNearby);

router.post('/merge', requireRole('police'), mergeIncidents);
router.get('/incidents', requireRole('police'), getIncidents);
router.get('/statistics', requireRole('police'), getStatistics);
router.get('/dashboard', requireRole('police'), getDashboard);
router.get('/incident/:id', requireRole('police'), getIncidentById);
router.get('/patrol-priority', requireRole('police', 'admin'), getPatrolPriority);

module.exports = router;
