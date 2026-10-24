import crypto from "node:crypto";

export function requestId(req, res, next) {
  const incoming = req.get("x-request-id");
  const safe =
    incoming && /^[A-Za-z0-9-]{8,80}$/.test(incoming)
      ? incoming
      : crypto.randomUUID();
  req.id = safe;
  res.setHeader("X-Request-Id", safe);
  next();
}
