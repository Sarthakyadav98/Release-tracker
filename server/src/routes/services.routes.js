const { Router } = require('express');
const validate = require('../middleware/validate');
const { idParams } = require('../validators/common');
const { createServiceBody } = require('../validators/service.schema');
const ctrl = require('../controllers/services.controller');

const router = Router();

router.get('/', ctrl.listServices);
router.post('/', validate({ body: createServiceBody }), ctrl.createService);
router.get('/:id', validate({ params: idParams }), ctrl.getService);

module.exports = router;
