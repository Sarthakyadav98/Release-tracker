const { z } = require('zod');

// Checked before hitting MongoDB, so a malformed id is a clear 400, not a cast error.
const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'must be a valid id');

const idParams = z.object({ id: objectId });

module.exports = { objectId, idParams };
