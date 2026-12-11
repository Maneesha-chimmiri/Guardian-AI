const express = require('express');
const {
  listContacts,
  createContact,
  deleteContact,
} = require('../controllers/contactController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

router.get('/', listContacts);
router.post('/', createContact);
router.delete('/:id', deleteContact);

module.exports = router;
