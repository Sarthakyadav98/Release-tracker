const { Service } = require('../models/Service');
const { Deployment, ENVIRONMENTS } = require('../models/Deployment');
const AppError = require('../utils/AppError');

// Newest first, with _id as the tiebreaker: two deployments can land in the same
// millisecond, and "what is live" must still have one answer.
const NEWEST_FIRST = { createdAt: -1, _id: -1 };

const blankEnvironments = () => Object.fromEntries(ENVIRONMENTS.map((env) => [env, null]));

async function assertServiceExists(id) {
  const exists = await Service.exists({ _id: id });
  if (!exists) throw new AppError(404, 'NOT_FOUND', 'Service not found');
}

// A version only reaches production through staging: the same service must
// already have that exact version recorded as successful there.
async function createDeployment(data) {
  await assertServiceExists(data.service);

  if (data.environment === 'production') {
    const promoted = await Deployment.exists({
      service: data.service,
      environment: 'staging',
      version: data.version,
      status: 'success',
    });
    if (!promoted) {
      throw new AppError(
        422,
        'PROMOTION_BLOCKED',
        `Version ${data.version} has no successful staging deployment, so it cannot go to production`
      );
    }
  }

  return Deployment.create(data);
}

async function listDeployments({ service, environment, status, page, limit }) {
  const filter = {
    ...(service ? { service } : {}),
    ...(environment ? { environment } : {}),
    ...(status ? { status } : {}),
  };

  const [total, items] = await Promise.all([
    Deployment.countDocuments(filter),
    Deployment.find(filter)
      .sort(NEWEST_FIRST)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('service', 'name')
      .lean(),
  ]);

  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

// Closing a deployment out is a one-way move from in_progress. The guard is in
// the query itself, so two concurrent calls cannot both succeed; the extra
// lookup only runs on the failing path, to tell 404 from 409.
async function updateDeploymentStatus(id, status) {
  const updated = await Deployment.findOneAndUpdate(
    { _id: id, status: 'in_progress' },
    { status },
    { new: true, runValidators: true }
  );
  if (updated) return updated;

  const exists = await Deployment.exists({ _id: id });
  if (!exists) throw new AppError(404, 'NOT_FOUND', 'Deployment not found');

  throw new AppError(
    409,
    'INVALID_STATUS_TRANSITION',
    'Only a deployment that is in_progress can be marked success or failed'
  );
}

// A rollback is recorded as its own successful deployment of an older version,
// remembering the version it replaced.
async function rollbackDeployment({ service, environment, targetVersion, deployedBy, notes }) {
  await assertServiceExists(service);

  const current = await Deployment.findOne({ service, environment, status: 'success' })
    .sort(NEWEST_FIRST)
    .lean();
  if (!current) {
    throw new AppError(
      422,
      'INVALID_ROLLBACK_TARGET',
      `Nothing has been deployed successfully to ${environment} yet, so there is nothing to roll back`
    );
  }
  if (current.version === targetVersion) {
    throw new AppError(
      422,
      'INVALID_ROLLBACK_TARGET',
      `Version ${targetVersion} is already live in ${environment}`
    );
  }

  const deployedBefore = await Deployment.exists({
    service,
    environment,
    version: targetVersion,
    status: 'success',
  });
  if (!deployedBefore) {
    throw new AppError(
      422,
      'INVALID_ROLLBACK_TARGET',
      `Version ${targetVersion} has never been deployed successfully to ${environment}`
    );
  }

  return Deployment.create({
    service,
    environment,
    version: targetVersion,
    deployedBy,
    ...(notes ? { notes } : {}),
    type: 'rollback',
    status: 'success',
    rollbackFrom: current.version,
  });
}

// What is live everywhere: the newest successful deployment per service and
// environment, in one pass over the successes.
async function getOverview() {
  const [services, live] = await Promise.all([
    Service.find().sort({ name: 1 }).lean(),
    Deployment.aggregate([
      { $match: { status: 'success' } },
      { $sort: NEWEST_FIRST },
      {
        $group: {
          _id: { service: '$service', environment: '$environment' },
          version: { $first: '$version' },
          deployedBy: { $first: '$deployedBy' },
          createdAt: { $first: '$createdAt' },
          type: { $first: '$type' },
        },
      },
      {
        $lookup: {
          from: Service.collection.name,
          localField: '_id.service',
          foreignField: '_id',
          as: 'service',
        },
      },
      { $unwind: '$service' },
    ]),
  ]);

  const byService = new Map();
  for (const row of live) {
    const key = String(row.service._id);
    const entry = byService.get(key) || {
      service: { _id: row.service._id, name: row.service.name, team: row.service.team },
      ...blankEnvironments(),
    };
    entry[row._id.environment] = {
      version: row.version,
      deployedBy: row.deployedBy,
      createdAt: row.createdAt,
      type: row.type,
    };
    byService.set(key, entry);
  }

  // The pipeline can only report a service that has deployed something, so the
  // service list supplies both the order and the ones with nothing live yet.
  const items = services.map(
    (service) =>
      byService.get(String(service._id)) || {
        service: { _id: service._id, name: service.name, team: service.team },
        ...blankEnvironments(),
      }
  );

  return { items };
}

module.exports = {
  createDeployment,
  listDeployments,
  updateDeploymentStatus,
  rollbackDeployment,
  getOverview,
};
