const { Router } = require('express');
const validate = require('../middleware/validate');
const { idParams } = require('../validators/common');
const {
  createDeploymentBody,
  listDeploymentsQuery,
  updateStatusBody,
  rollbackBody,
} = require('../validators/deployment.schema');
const ctrl = require('../controllers/deployments.controller');

const router = Router();

router.get('/', validate({ query: listDeploymentsQuery }), ctrl.listDeployments);
router.post('/', validate({ body: createDeploymentBody }), ctrl.createDeployment);
// Before the /:id routes, so the literal path is never read as an id.
router.post('/rollback', validate({ body: rollbackBody }), ctrl.rollbackDeployment);
router.patch(
  '/:id/status',
  validate({ params: idParams, body: updateStatusBody }),
  ctrl.updateDeploymentStatus
);

module.exports = router;
