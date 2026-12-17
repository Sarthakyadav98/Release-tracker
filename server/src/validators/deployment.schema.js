const { z } = require('zod');
const { objectId } = require('./common');
const { ENVIRONMENTS, STATUSES } = require('../models/Deployment');

// The enums come from the model, so the API and the schema can never disagree.
const environment = z.enum(ENVIRONMENTS);
const status = z.enum(STATUSES);

// Accepts "1.2.3" or "v1.2.3" and stores the canonical form. The model does the
// same on save, but the promotion gate and the rollback checks compare versions
// as strings before anything is written, so req.validated has to be canonical too.
const version = z
  .string()
  .trim()
  .regex(/^v?\d+\.\d+\.\d+$/i, 'must look like 1.2.3 or v1.2.3')
  .transform((v) => v.replace(/^v/i, ''));

const commitSha = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-f0-9]{7,40}$/, 'must be 7-40 hex characters');

const createDeploymentBody = z
  .object({
    service: objectId,
    environment,
    version,
    // An empty string from a form means "not provided".
    commitSha: z
      .union([z.literal(''), commitSha])
      .optional()
      .transform((v) => (v === '' ? undefined : v)),
    deployedBy: z.string().trim().min(2).max(40),
    status,
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

// Query values arrive as strings, so page and limit are coerced; validate() puts
// the parsed result on req.validated.query and leaves req.query untouched.
const listDeploymentsQuery = z
  .object({
    service: objectId.optional(),
    environment: environment.optional(),
    status: status.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

// Only the two closing statuses: this endpoint finishes a deployment that is
// still in_progress, it cannot reopen one.
const updateStatusBody = z.object({ status: z.enum(['success', 'failed']) }).strict();

const rollbackBody = z
  .object({
    service: objectId,
    environment,
    targetVersion: version,
    deployedBy: z.string().trim().min(2).max(40),
    notes: z.string().trim().max(300).optional(),
  })
  .strict();

module.exports = {
  createDeploymentBody,
  listDeploymentsQuery,
  updateStatusBody,
  rollbackBody,
};
