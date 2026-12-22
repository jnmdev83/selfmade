import { AppError } from '../utils/errors.js';

/**
 * Formats Zod issues into a field -> messages map.
 * @param {import('zod').ZodIssue[]} issues
 * @returns {Record<string, string[]>}
 */
function formatZodIssues(issues) {
  const fields = {};
  for (const issue of issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
    if (!fields[key]) {
      fields[key] = [];
    }
    fields[key].push(issue.message);
  }
  return fields;
}

/**
 * Express middleware that validates req.body, req.query, and req.params with Zod schemas.
 * @param {{ body?: import('zod').ZodTypeAny, query?: import('zod').ZodTypeAny, params?: import('zod').ZodTypeAny }} schemas
 * @returns {Function}
 */
export function validate(schemas) {
  return (req, _res, next) => {
    const targets = [
      ['body', schemas.body],
      ['query', schemas.query],
      ['params', schemas.params],
    ];

    for (const [key, schema] of targets) {
      if (!schema) continue;
      const result = schema.safeParse(req[key]);
      if (!result.success) {
        return next(
          new AppError(
            400,
            'VALIDATION_ERROR',
            'Please fix the highlighted input fields.',
            formatZodIssues(result.error.issues)
          )
        );
      }
      req[key] = result.data;
    }

    return next();
  };
}
