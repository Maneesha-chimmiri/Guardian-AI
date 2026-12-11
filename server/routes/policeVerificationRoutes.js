const express = require('express');
const { getPending, getFlagged, getById, approve, reject } = require('../controllers/policeVerificationController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// Registration itself (Steps 2-5) happens at signup time, before any account
// exists - see POST /api/auth/signup/police in authController.js. Everything
// under this router is the admin-only review side (Step 6).
router.use(requireAuth, requireRole('admin'));

router.get('/pending', getPending);
router.get('/flagged', getFlagged);
router.get('/:id', getById);
router.patch('/:id/approve', approve);
router.patch('/:id/reject', reject);

module.exports = router;
