const mongoose = require('mongoose');

const ENVIRONMENTS = ['dev', 'staging', 'production'];
const STATUSES = ['in_progress', 'success', 'failed'];
const TYPES = ['deploy', 'rollback'];

const deploymentSchema = new mongoose.Schema(
  {
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    environment: {
      type: String,
      required: true,
      enum: ENVIRONMENTS,
    },
    version: {
      type: String,
      required: true,
      // Store one canonical form ("v1.2.3" -> "1.2.3") so the promotion gate
      // and rollback checks, which compare versions as strings, stay correct.
      set: (v) => (typeof v === 'string' ? v.trim().replace(/^v/i, '') : v),
      match: [/^\d+\.\d+\.\d+$/, 'version must look like 1.2.3 or v1.2.3'],
    },
    commitSha: {
      type: String,
      trim: true,
      lowercase: true,
      match: [/^[a-f0-9]{7,40}$/, 'commitSha must be 7-40 hex characters'],
    },
    deployedBy: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 40,
    },
    status: {
      type: String,
      required: true,
      enum: STATUSES,
    },
    type: {
      type: String,
      enum: TYPES,
      default: 'deploy',
    },
    rollbackFrom: {
      type: String,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 300,
    },
  },
  { timestamps: true }
);

deploymentSchema.index({ service: 1, environment: 1, status: 1, createdAt: -1 });

const Deployment = mongoose.model('Deployment', deploymentSchema);

module.exports = { Deployment, ENVIRONMENTS, STATUSES, TYPES };
