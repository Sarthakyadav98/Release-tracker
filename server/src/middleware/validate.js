// Validates request parts against zod schemas: validate({ params, query, body }).
// Parsed (trimmed, defaulted, coerced) values go on req.validated, because in
// Express 5 req.query is a read-only getter and can't be overwritten.
// A failed parse throws a ZodError, which Express passes to the error handler.
const validate = (schemas) => (req, res, next) => {
  req.validated = {};
  for (const part of ['params', 'query', 'body']) {
    if (schemas[part]) {
      req.validated[part] = schemas[part].parse(req[part] ?? {});
    }
  }
  next();
};

module.exports = validate;
