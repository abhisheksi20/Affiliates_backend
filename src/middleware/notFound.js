import { NotFoundError } from "../errors/AppError.js";

export function notFound(_req, _res, next) {
  next(new NotFoundError("The requested endpoint does not exist"));
}
