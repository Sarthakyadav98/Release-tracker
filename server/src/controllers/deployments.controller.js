const deploymentService = require('../services/deployment.service');

async function createDeployment(req, res) {
  const deployment = await deploymentService.createDeployment(req.validated.body);
  res.status(201).json(deployment);
}

async function listDeployments(req, res) {
  const result = await deploymentService.listDeployments(req.validated.query);
  res.json(result);
}

async function updateDeploymentStatus(req, res) {
  const { id } = req.validated.params;
  const { status } = req.validated.body;
  const deployment = await deploymentService.updateDeploymentStatus(id, status);
  res.json(deployment);
}

async function rollbackDeployment(req, res) {
  const deployment = await deploymentService.rollbackDeployment(req.validated.body);
  res.status(201).json(deployment);
}

// What is live in every environment, for every service.
async function getOverview(req, res) {
  const overview = await deploymentService.getOverview();
  res.json(overview);
}

module.exports = {
  createDeployment,
  listDeployments,
  updateDeploymentStatus,
  rollbackDeployment,
  getOverview,
};
