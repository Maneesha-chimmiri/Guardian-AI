const express = require('express');
const { createReport, getReports, markFound } = require('../controllers/missingPersonController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

router.post('/', createReport);
router.get('/', getReports);
router.patch('/:id/found', markFound);

module.exports = router;
