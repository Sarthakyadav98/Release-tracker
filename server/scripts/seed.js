// Fills the database with a realistic history so the overview and service pages
// have something to show. WARNING: it deletes all services and deployments first.
// Usage: npm run seed
require('dotenv').config();
const mongoose = require('mongoose');
const { Service } = require('../src/models/Service');
const { Deployment } = require('../src/models/Deployment');

const HOUR = 60 * 60 * 1000;
const hoursAgo = (h) => new Date(Date.now() - h * HOUR);

const services = [
  { name: 'auth-api', team: 'platform', repoUrl: 'https://github.com/acme/auth-api', description: 'Login, sessions and tokens' },
  { name: 'payments-service', team: 'payments', repoUrl: 'https://github.com/acme/payments-service', description: 'Checkout and refunds' },
  { name: 'web-frontend', team: 'web', repoUrl: 'https://github.com/acme/web-frontend', description: 'Customer-facing React app' },
  { name: 'notifications-worker', team: 'platform', description: 'Email and SMS queue consumer' },
];

// [service, environment, version, status, hoursAgo, deployedBy, extra]
const history = [
  // auth-api: a normal promotion, then a bad 1.4.0 rolled back in production.
  ['auth-api', 'dev', '1.3.0', 'success', 120, 'priya'],
  ['auth-api', 'staging', '1.3.0', 'success', 110, 'priya'],
  ['auth-api', 'production', '1.3.0', 'success', 100, 'rahul'],
  ['auth-api', 'dev', '1.4.0', 'success', 50, 'priya'],
  ['auth-api', 'staging', '1.4.0', 'success', 40, 'priya'],
  ['auth-api', 'production', '1.4.0', 'success', 30, 'rahul'],
  ['auth-api', 'production', '1.3.0', 'success', 28, 'rahul', { type: 'rollback', rollbackFrom: '1.4.0', notes: 'Login errors spiked after 1.4.0' }],
  ['auth-api', 'dev', '1.4.1', 'in_progress', 1, 'priya', { notes: 'Fix for the 1.4.0 session bug' }],

  // payments-service: the newest staging deploy failed, so staging still runs 2.0.3.
  ['payments-service', 'dev', '2.0.3', 'success', 90, 'arjun'],
  ['payments-service', 'staging', '2.0.3', 'success', 80, 'arjun'],
  ['payments-service', 'production', '2.0.3', 'success', 70, 'meera'],
  ['payments-service', 'dev', '2.1.0', 'success', 20, 'arjun'],
  ['payments-service', 'staging', '2.1.0', 'failed', 10, 'arjun', { notes: 'Migration timed out' }],

  // web-frontend: only in dev and staging so far.
  ['web-frontend', 'dev', '0.9.0', 'success', 60, 'sneha'],
  ['web-frontend', 'staging', '0.9.0', 'success', 45, 'sneha'],
  ['web-frontend', 'dev', '0.10.0', 'success', 5, 'sneha'],

  // notifications-worker: no deployments yet (shows empty cells).
];

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log(`Seeding ${mongoose.connection.name}...`);

  await Promise.all([Service.deleteMany({}), Deployment.deleteMany({})]);
  // Rebuild indexes so the unique name index exists even on a fresh database.
  await Promise.all([Service.syncIndexes(), Deployment.syncIndexes()]);

  const created = await Service.insertMany(services);
  const idByName = Object.fromEntries(created.map((s) => [s.name, s._id]));

  // Raw insert so the historical createdAt values are kept
  // (Mongoose timestamps would stamp every record with "now").
  const docs = history.map(([service, environment, version, status, h, deployedBy, extra = {}]) => ({
    service: idByName[service],
    environment,
    version,
    status,
    deployedBy,
    type: 'deploy',
    ...extra,
    createdAt: hoursAgo(h),
    updatedAt: hoursAgo(h),
  }));
  await Deployment.collection.insertMany(docs);

  console.log(`Inserted ${created.length} services and ${docs.length} deployments.`);
  await mongoose.disconnect();
}

seed().catch(async (err) => {
  console.error('Seed failed:', err.message);
  await mongoose.disconnect();
  process.exit(1);
});
