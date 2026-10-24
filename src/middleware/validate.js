import { ZodError } from "zod";
import { ValidationError } from "../errors/AppError.js";

export function validate(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse({
      body: req.body ?? {},
      query: req.query ?? {},
      params: req.params ?? {},
    });

    if (!parsed.success) {
      return next(
        new ValidationError(
          "The request contains invalid data",
          formatZodError(parsed.error),
        ),
      );
    }

    req.validated = parsed.data;
    next();
  };
}

export function formatZodError(error) {
  if (!(error instanceof ZodError)) {
    return [];
  }
  return error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}
