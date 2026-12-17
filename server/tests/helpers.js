// Tests run against a separate database (MONGODB_URI_TEST) that is wiped between tests.
require('dotenv').config();
const mongoose = require('mongoose');
const { Service } = require('../src/models/Service');
const { Deployment } = require('../src/models/Deployment');

async function connectTestDb() {
  const uri = process.env.MONGODB_URI_TEST;
  if (!uri) throw new Error('Set MONGODB_URI_TEST in server/.env to run the tests.');
  if (uri === process.env.MONGODB_URI) throw new Error('MONGODB_URI_TEST must point to a different database than MONGODB_URI.');
  await mongoose.connect(uri);
  // Make sure the unique index on service name exists before the duplicate test runs.
  await Promise.all([Service.init(), Deployment.init()]);
}

async function clearDb() {
  await Promise.all([Service.deleteMany({}), Deployment.deleteMany({})]);
}

async function disconnectTestDb() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

module.exports = { connectTestDb, clearDb, disconnectTestDb };
