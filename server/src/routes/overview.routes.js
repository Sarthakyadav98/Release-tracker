const { Router } = require('express');
const ctrl = require('../controllers/deployments.controller');

const router = Router();

// Mounted at /api/overview; the handler lives with the other deployment reads.
router.get('/', ctrl.getOverview);

module.exports = router;
