const express = require('express');
const {
  createWard,
  getWards,
  setSafeZone,
  updateLocation,
  deleteWard,
} = require('../controllers/wardController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth, requireRole('citizen'));

router.post('/', createWard);
router.get('/', getWards);
router.patch('/:id/safe-zone', setSafeZone);
router.patch('/:id/location', updateLocation);
router.delete('/:id', deleteWard);

module.exports = router;
