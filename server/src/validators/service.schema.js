const { z } = require('zod');

const httpUrl = z
  .string()
  .trim()
  .url('must be a valid URL')
  .refine((v) => /^https?:\/\//i.test(v), 'must start with http:// or https://');

const createServiceBody = z
  .object({
    name: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9-]{2,40}$/, 'must be 2-40 lowercase letters, digits or hyphens'),
    team: z.string().trim().min(2).max(40),
    // An empty string from a form means "not provided".
    repoUrl: z.union([z.literal(''), httpUrl]).optional(),
    description: z.string().trim().max(200).optional(),
  })
  .strict();

module.exports = { createServiceBody };
