const { Service } = require('../models/Service');
const { Deployment, ENVIRONMENTS } = require('../models/Deployment');
const AppError = require('../utils/AppError');

async function listServices(req, res) {
  const services = await Service.find().sort({ name: 1 }).lean();
  res.json({ items: services });
}

async function createService(req, res) {
  const { repoUrl, ...rest } = req.validated.body;
  // A duplicate name throws a Mongo 11000 error -> 409 in the error handler.
  const service = await Service.create({ ...rest, ...(repoUrl ? { repoUrl } : {}) });
  res.status(201).json(service);
}

// One service plus what is live in each environment:
// the latest successful deployment there, or null if nothing has succeeded yet.
async function getService(req, res) {
  const { id } = req.validated.params;
  const service = await Service.findById(id).lean();
  if (!service) throw new AppError(404, 'NOT_FOUND', 'Service not found');

  const latest = await Promise.all(
    ENVIRONMENTS.map((environment) =>
      Deployment.findOne({ service: id, environment, status: 'success' })
        .sort({ createdAt: -1, _id: -1 })
        .lean()
    )
  );

  const current = Object.fromEntries(ENVIRONMENTS.map((env, i) => [env, latest[i]]));
  res.json({ ...service, current });
}

module.exports = { listServices, createService, getService };
