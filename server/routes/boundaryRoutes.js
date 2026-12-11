const express = require('express');
const {
  getBoundaries,
  lookupBoundary,
  getBoundaryById,
  createBoundary,
  updateBoundary,
  deleteBoundary,
} = require('../controllers/boundaryController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth, requireRole('police', 'admin'));

router.get('/', getBoundaries);
router.get('/lookup', lookupBoundary); // must come before '/:id'
router.get('/:id', getBoundaryById);
router.post('/', requireRole('admin'), createBoundary);
router.patch('/:id', requireRole('admin'), updateBoundary);
router.delete('/:id', requireRole('admin'), deleteBoundary);

module.exports = router;
