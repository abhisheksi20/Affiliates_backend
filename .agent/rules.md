# Backend Engineering Rules — Affiliate Management Platform

## 1. Role and Objective

Act as a Senior Backend Engineer designing and implementing a secure, maintainable, production-minded backend for an Affiliate Management Platform.

The backend will support three workflows:
1. Affiliate-facing mobile application.
2. Internal affiliate operations dashboard.
3. Finance team commission and payout management.

The objective is to deliver a reliable, independently runnable REST API that is easy to understand, test, maintain, and extend.

Do not overengineer the application. Prefer a well-structured modular monolith over microservices. Prioritize correctness, security, maintainability, and completion of the core business workflow.

## 2. Mandatory Technology Stack

- Runtime: Node.js using JavaScript ES modules.
- Framework: Express.js.
- Language: JavaScript unless TypeScript is explicitly requested.
- Database: MongoDB.
- ODM: Mongoose.
- Request validation: Zod.
- Authentication: JWT-based authentication with appropriately managed access and refresh tokens.
- Password hashing: Argon2id or bcrypt with secure configuration.
- Security middleware: Helmet, CORS, rate limiting, and other appropriate Express security controls.
- Testing: Vitest or Jest with Supertest.
- Logging: Pino or another structured logging library.
- Environment validation: Zod.

Use stable, mutually compatible package versions. Avoid unnecessary dependencies and do not introduce an alternative framework or database without approval.

## 3. Architecture and Project Structure

Follow a modular MVC architecture with a distinct service layer.

Use the following responsibilities:

- **Routes:** Define endpoints, HTTP methods, middleware, and route-specific permissions.
- **Controllers:** Extract validated request data, invoke services, and format HTTP responses. Controllers must not contain business logic or database queries.
- **Services:** Implement business rules, orchestrate operations, enforce state transitions, and coordinate database transactions.
- **Models:** Define Mongoose schemas, indexes, constraints, and persistence-related behavior.
- **Validators:** Define Zod schemas for request bodies, route parameters, query parameters, environment variables, and other external inputs.
- **Middleware:** Implement authentication, authorization, validation, rate limiting, request IDs, and other cross-cutting concerns.
- **Errors:** Define the base application error and specialized error classes.
- **Utils:** Contain genuinely reusable utilities such as token helpers and pagination helpers.
- **Config:** Manage environment configuration, database connections, and application settings.
- **Tests:** Cover unit, integration, security, and critical business workflows.

Suggested structure:

src/
  app.js
  server.js
  config/
    env.js
    database.js
  modules/
    auth/
      auth.routes.js
      auth.controller.js
      auth.service.js
      auth.validator.js
    affiliates/
    referrals/
    commissions/
    payouts/
    users/
  middleware/
    authenticate.js
    authorize.js
    validate.js
    rateLimiter.js
    requestId.js
    notFound.js
    errorHandler.js
  errors/
    AppError.js
    ValidationError.js
    AuthenticationError.js
    AuthorizationError.js
    NotFoundError.js
    ConflictError.js
    RateLimitError.js
    DatabaseError.js
    ExternalServiceError.js
  utils/
    asyncHandler.js
    logger.js
    pagination.js
  tests/

Adapt this structure when necessary, but maintain clear separation of concerns. Keep related functionality together and avoid creating files or abstractions that add no meaningful value.

## 4. Request Validation with Zod

Zod validation is mandatory for every externally supplied request input.

Requirements:

1. Define explicit schemas for request bodies, query parameters, and route parameters.
2. Validate requests before controllers or services execute.
3. Create reusable validation middleware that parses input with Zod.
4. Prefer strict schemas that reject unexpected fields where appropriate.
5. Validate IDs, email addresses, pagination, sorting, enums, numeric ranges, dates, and monetary inputs.
6. Reject malformed ObjectIds before querying MongoDB.
7. Never trust client-supplied roles, ownership identifiers, commission status, payment status, calculated commission amounts, or other privileged fields.
8. Normalize inputs where appropriate, such as trimming strings and normalizing email addresses.
9. Use safe parsing or structured parsing errors and convert validation failures into the centralized application error format.
10. Do not duplicate validation rules unnecessarily across controllers and services.

Validate environment variables at startup with Zod. Fail fast with a clear configuration error when required variables are missing or invalid.

Do not silently coerce ambiguous input. Only coerce values when the conversion is intentional and well-defined.

## 5. Centralized Error Handling

Implement one common asynchronous handler and one global Express error-handling middleware.

### Base error

Create a reusable `AppError` base class containing:

- Human-readable message.
- HTTP status code.
- Stable machine-readable error code.
- Operational versus unexpected error classification.
- Optional safe metadata for clients.
- Correct prototype behavior and stack-trace preservation.

Create specialized error classes extending `AppError`, including:

- `ValidationError`
- `AuthenticationError`
- `AuthorizationError`
- `NotFoundError`
- `ConflictError`
- `RateLimitError`
- `DatabaseError`
- `ExternalServiceError`

Add additional classes only when they represent a meaningful distinction.

### Async handler

Implement a common `asyncHandler` wrapper that forwards rejected promises and thrown errors to Express error middleware. All asynchronous route controllers must use this wrapper or an equivalent centralized mechanism supported by the chosen Express version.

Do not mix multiple competing asynchronous error-handling patterns.

### Global error middleware

Implement a final global error handler that:

1. Converts known application errors into consistent HTTP responses.
2. Handles Zod validation failures.
3. Handles Mongoose validation and duplicate-key errors.
4. Handles invalid ObjectIds and database connectivity failures appropriately.
5. Maps known errors to appropriate HTTP status codes.
6. Returns a generic message for unexpected internal errors.
7. Never exposes stack traces, secrets, raw database errors, or sensitive implementation details in production.
8. Logs unexpected errors with the request ID and relevant diagnostic context.
9. Avoids sending a response twice when headers have already been sent.
10. Preserves the correct status code and headers for recognized HTTP errors.

Use a consistent response format:

Success:
{
  "success": true,
  "message": "Operation completed successfully",
  "data": {},
  "meta": {}
}

Error:
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request contains invalid data",
    "details": []
  },
  "requestId": "..."
}

Omit `meta` when unnecessary. Keep error details safe and predictable. Do not expose internal stack traces or raw exception messages to clients.

## 6. Security Requirements

Security is mandatory, not optional.

### Express security

- Configure Helmet with appropriate secure defaults.
- Configure CORS using an explicit environment-based allowlist of trusted origins.
- Never use unrestricted CORS with credentials.
- Apply rate limiting to all appropriate public endpoints.
- Use stricter limits for login, registration, password recovery, token refresh, and other sensitive endpoints.
- Use appropriate request body size limits.
- Reject unsupported content types for JSON endpoints where appropriate.
- Disable unnecessary framework fingerprinting, including the `X-Powered-By` header.
- Use HTTPS in production, with secure proxy settings configured only for trusted infrastructure.
- Avoid exposing detailed operational information through health or diagnostic endpoints.

### Authentication and authorization

- Hash passwords using Argon2id or bcrypt; never store plaintext passwords.
- Use short-lived access tokens and a defined refresh-token rotation/revocation strategy.
- Validate token signature, expiry, issuer, and audience as applicable.
- Do not place sensitive information in JWT payloads.
- Store refresh tokens securely, preferably as hashes in the database.
- Implement logout and token revocation where required.
- Enforce role-based access control on the server for every protected operation.
- Check resource ownership and permissions in the service layer where appropriate.
- Never rely on frontend visibility or disabled buttons as authorization.
- Return appropriate authentication and authorization errors without disclosing unnecessary account information.

Required roles should include at least `AFFILIATE`, `ADMIN`, `AFFILIATE_MANAGER`, and `FINANCE`, unless a simpler, explicitly documented role design adequately supports the same separation of responsibilities.

### Database and data security

- Use Mongoose schemas with explicit field definitions and validation.
- Add appropriate unique indexes and query indexes.
- Never build raw MongoDB queries from untrusted client objects.
- Never pass user-controlled objects directly into MongoDB filters or update operators.
- Allowlist fields that may be updated; do not spread arbitrary request bodies into database updates.
- Protect against NoSQL injection and mass-assignment vulnerabilities.
- Exclude passwords, token hashes, and sensitive payout details from ordinary API responses.
- Avoid logging passwords, tokens, full payment credentials, or other sensitive data.
- Use environment variables for secrets and database credentials.
- Never commit `.env` files or production secrets.
- Provide `.env.example` with placeholder values only.
- Configure production MongoDB access with least-privilege credentials and appropriate network restrictions.

### Rate limiting and abuse prevention

Use a maintained Express-compatible rate-limiting library.

Configure sensible, documented limits for:
- General API requests.
- Login and authentication attempts.
- Registration and password recovery.
- Sensitive administrative operations.

Use a shared rate-limit store if the application is deployed across multiple instances. An in-memory limiter is acceptable for a single-instance development setup, but document its limitation.

Do not treat rate limiting as a substitute for authentication, authorization, or business-level idempotency.

## 7. Affiliate Business Logic and Data Integrity

The backend must enforce business rules independently of the frontend.

### Affiliates and referrals

- Generate unique affiliate referral codes using a collision-safe strategy backed by a unique database index.
- Ensure a referral is attributed to a valid affiliate.
- Prevent duplicate conversion processing using a stable unique conversion identifier.
- Do not allow an affiliate to modify another affiliate's records.
- Use a documented policy for self-referrals and invalid conversions.
- Keep referral and commission records traceable to their source.

### Commission management

Define an explicit commission lifecycle, for example:

`PENDING → APPROVED → QUEUED_FOR_PAYOUT → PAID`

Rejected commissions should transition to a terminal `REJECTED` state, with any reversal or reopening process explicitly defined.

- Calculate commission amounts on the server using a documented rate and rounding policy.
- Use integer minor currency units (for example, paise for INR) where appropriate; never rely on floating-point arithmetic for financial calculations.
- Store the currency with each monetary record.
- Prevent unauthorized or invalid state transitions.
- Record the actor, timestamp, and relevant reason for approval or rejection.
- Prevent rejected, already-paid, or otherwise ineligible commissions from entering a payout.
- Do not allow arbitrary client updates to commission amounts or statuses.
- Keep commission records auditable and avoid destructive edits to financial history.

### Payout management

- Separate commission approval from payout execution.
- Verify that every commission included in a payout is eligible and not already allocated to another payout.
- Calculate payout totals on the server.
- Prevent duplicate payout processing using idempotency keys and database constraints where appropriate.
- Use MongoDB transactions when multiple related records must change atomically and the deployment supports transactions.
- Never assume that a transaction or a frontend button alone guarantees exactly-once external payment execution.
- For external payment providers, use provider idempotency support when available and reconcile uncertain outcomes before retrying.
- If payments are simulated for V1, label them clearly and implement a controlled payment-status transition.
- Store payment references and failure information safely.
- Record a complete audit trail of payout creation, processing, success, and failure.

### Concurrency and financial consistency

- Protect commission allocation and payout processing against concurrent requests.
- Use conditional database updates, unique constraints, and transactions where appropriate.
- Do not rely solely on checking a document in application memory before updating it.
- Ensure a commission cannot be paid twice when two finance users act concurrently.
- Define retry behavior for transient failures.
- Do not automatically mark a payment as successful merely because a request was submitted to an external provider.

## 8. Database and API Design

- Use modular Mongoose models and explicit schema definitions.
- Add unique indexes for email addresses, referral codes, conversion identifiers, and other required idempotency keys.
- Add indexes for frequently used filters, including affiliate ID, commission status, payout status, and timestamps.
- Use pagination for list endpoints; do not return unbounded collections.
- Validate pagination limits and sorting fields.
- Use projections or explicit response DTOs to prevent accidental exposure of sensitive fields.
- Use a consistent UTC timestamp convention.
- Define a clear API versioning strategy, such as `/api/v1`.
- Use appropriate HTTP methods and status codes.
- Return `201` for resource creation where appropriate, `204` for successful empty responses where appropriate, and meaningful `4xx` or `5xx` responses.
- Use explicit DTOs or response mappers rather than returning entire Mongoose documents indiscriminately.
- Avoid N+1 query patterns and unnecessary database round trips.
- Use atomic operations or transactions when the business rules require them.

## 9. Logging, Observability, and Reliability

- Use structured logs with a consistent format.
- Generate or propagate a validated request ID.
- Include the request ID in logs and error responses.
- Record relevant actor IDs and operation outcomes for sensitive actions.
- Redact authorization headers, cookies, tokens, passwords, and sensitive financial information.
- Do not log every request body indiscriminately.
- Add a liveness endpoint and, where appropriate, a readiness endpoint that checks required dependencies.
- Handle MongoDB connection failures and shutdown cleanly.
- Implement graceful shutdown for the HTTP server and database connection.
- Avoid silently swallowing errors.
- Do not use `console.log` as the main production logging strategy.

## 10. Environment Configuration

Create `.env.example` documenting all required configuration, such as:

- `NODE_ENV`
- `PORT`
- `MONGODB_URI`
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`, if applicable
- Access-token and refresh-token expiry settings
- `CORS_ORIGINS`
- Rate-limiting configuration where configurable
- Logging configuration
- Any payment-provider variables, if applicable

Use strong secrets only through environment configuration. Validate all configuration at startup, and never use placeholder secrets as production defaults.

The server must fail fast when critical configuration is missing. Do not silently fall back to insecure values.

## 11. Testing Requirements

Write tests for both ordinary behavior and failure scenarios.

At minimum, cover:

- Zod request validation.
- Registration and authentication.
- Authentication failures and role-based access control.
- Affiliate ownership restrictions.
- Duplicate referral or conversion handling.
- Commission calculation and rounding.
- Invalid commission state transitions.
- Approval and rejection permissions.
- Payout eligibility and total calculation.
- Duplicate payout attempts.
- Concurrent commission allocation or payout processing.
- Global error response formatting.
- Rate limiting on sensitive endpoints.
- Protection against mass assignment and unauthorized field updates.

Use unit tests for business rules and integration tests for API/database behavior. Mock external payment providers in automated tests.

Do not claim tests pass unless they have actually been executed. Document any tests that require a real MongoDB instance or replica set.

## 12. Code Quality Rules

- Keep controllers thin and services responsible for business logic.
- Avoid duplicated logic, giant files, circular dependencies, and unnecessary abstractions.
- Use clear, consistent naming conventions.
- Prefer small, focused functions with explicit inputs and outputs.
- Avoid magic numbers; centralize meaningful configuration.
- Never leave critical business logic as TODOs or placeholder implementations.
- Do not silently catch and ignore exceptions.
- Do not add dependencies without a clear reason.
- Avoid premature optimization and unnecessary design patterns.
- Add comments for non-obvious business rules, concurrency handling, and security decisions, rather than narrating every line of code.
- Use ESLint and a consistent formatting convention.
- Ensure each repository can be configured and started independently.

## 13. API Documentation and README

Document:
- Prerequisites and installation.
- Environment setup.
- MongoDB setup and transaction requirements.
- Startup commands.
- API base URL and endpoint conventions.
- Authentication and role requirements.
- Request and response examples.
- Error response format.
- Pagination and filtering behavior.
- Commission lifecycle and payout rules.
- Test commands.
- Known limitations and tradeoffs.
- Demo users or seed data instructions, if provided.

Never commit real credentials or production data.

## 14. Implementation Workflow

Follow this sequence:

1. Inspect the existing repository before modifying anything.
2. Identify the core entities, user roles, API contracts, and business workflows.
3. Define the database models, indexes, validation schemas, error classes, and architecture.
4. Implement configuration, database connectivity, security middleware, request validation, and global error handling.
5. Implement authentication and authorization.
6. Implement referrals and commission calculation.
7. Implement commission review and payout management with integrity protections.
8. Add pagination, filtering, logging, health checks, and API documentation.
9. Write and execute tests.
10. Verify clean startup, environment configuration, and the complete end-to-end happy path.

Implement working code rather than returning only a design or pseudocode.

Before introducing a significant architectural deviation, explain why it is needed. If requirements are ambiguous, make a reasonable, documented choice that supports the assignment and avoids unnecessary complexity.

## 15. Definition of Done

The backend is complete only when:

- It starts independently using documented instructions.
- All required environment variables are documented and validated.
- Zod validation is applied to external inputs.
- Security middleware and appropriate rate limits are configured.
- Controllers, services, models, and validators have clear responsibilities.
- Asynchronous errors are handled centrally.
- The global error handler returns consistent, safe responses.
- Authentication and authorization are enforced server-side.
- The affiliate-to-commission-to-payout workflow works end to end.
- Financial records cannot be paid twice through ordinary or concurrent requests.
- Critical database constraints and indexes are in place.
- Tests cover the most important business and security scenarios.
- The README accurately documents the implementation and limitations.

Prioritize a complete, secure, demonstrable V1 over a large collection of unfinished features.