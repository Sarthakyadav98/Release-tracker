const { ZodError } = require('zod');
const mongoose = require('mongoose');
const AppError = require('../utils/AppError');

// Every error response has the same shape: { error: { code, message, details? } }
function send(res, status, code, message, details) {
  const body = { error: { code, message } };
  if (details) body.error.details = details;
  return res.status(status).json(body);
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof AppError) {
    return send(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    return send(res, 400, 'VALIDATION_ERROR', 'Request validation failed', details);
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return send(res, 400, 'VALIDATION_ERROR', 'Request validation failed', details);
  }

  if (err instanceof mongoose.Error.CastError) {
    return send(res, 400, 'INVALID_ID', `Invalid value for ${err.path}`);
  }

  // Duplicate key from a unique index, e.g. a second service with the same name.
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    return send(res, 409, 'CONFLICT', `A record with this ${field} already exists`);
  }

  // Malformed JSON body (thrown by express.json()).
  if (err.type === 'entity.parse.failed') {
    return send(res, 400, 'INVALID_JSON', 'Request body is not valid JSON');
  }

  // Other request-body problems from express.json(): too large (413), aborted,
  // unsupported charset or encoding. These are the client's fault, not a 500.
  if (err.type?.startsWith('entity.') || err.type === 'request.aborted' || err.type?.endsWith('.unsupported')) {
    return send(res, err.status ?? 400, 'INVALID_REQUEST_BODY', err.message);
  }

  // Unknown error: log the details on the server, never send the stack to the client.
  console.error(err);
  return send(res, 500, 'INTERNAL_ERROR', 'Something went wrong');
}

module.exports = errorHandler;
