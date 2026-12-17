// An error we throw on purpose: it carries the HTTP status and a stable code
// that the client can rely on (e.g. PROMOTION_BLOCKED).
class AppError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

module.exports = AppError;
