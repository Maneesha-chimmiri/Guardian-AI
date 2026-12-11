const express = require('express');
const { chat, status } = require('../controllers/aiController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

router.get('/status', status);
router.post('/chat', chat);

module.exports = router;
