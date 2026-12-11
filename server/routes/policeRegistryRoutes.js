const express = require('express');
const { createEntry, listEntries } = require('../controllers/policeRegistryController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

router.post('/', createEntry);
router.get('/', listEntries);

module.exports = router;
