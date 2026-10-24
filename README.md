# Affiliate platform API

Express and MongoDB API for the affiliate program. Affiliates register and receive a referral code. Staff record a conversion, which creates one pending commission. An affiliate manager approves or rejects it. Finance pays approved commissions through a simulated payout. The mobile app and dashboard read this API. They do not calculate commissions or decide payment status.

The public checkout page is the dashboard route `/r/[code]`. It records a conversion through `POST /api/v1/demo/orders`. Staff can still create a conversion with `POST /api/v1/conversions`.

## Setup

1. Use Node.js 20 or newer.
2. Copy `.env.example` to `.env` and set `MONGODB_URI` plus both JWT secrets.
3. Install and start:

```bash
npm install
npm run dev
```

The API listens on `PORT`, default `4000`. Start MongoDB before the API. Each startup upserts the admin from `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`. A restart sets that admin password again. Other accounts are created by that admin in the dashboard. `npm run seed` still adds the local demo staff, affiliate `DEMO1001`, and sample orders. The dashboard and mobile app start after the API.

`GET /health` returns `{ "data": { "status": "ok" } }`.

## Demo accounts

`npm run seed` creates these local demo users. The password is the `SEED_PASSWORD` value, which is `DemoPass123!` in `.env.example`. The admin who can sign in before that seed is the `ADMIN_EMAIL` account.

| Email | Role |
| --- | --- |
| affiliate@demo.test | AFFILIATE |
| manager@demo.test | AFFILIATE_MANAGER |
| finance@demo.test | FINANCE |
| admin@demo.test | ADMIN |

The seeded affiliate code is `DEMO1001`. Seed data includes one pending commission, one approved commission, and one paid payout. Order amount is `DEMO_PRODUCT_PRICE_MINOR` (100000 minor units). At the default 10% rate that commission is 10000 minor units.

## Currency and commission

`DEFAULT_CURRENCY`, `CURRENCY_MINOR_UNIT_DIGITS`, and `DEFAULT_COMMISSION_RATE_BPS` come from the environment. Amounts are integers in minor units. The default is INR paise with 2 decimal digits and a 10% rate (`1000` basis points).

Commission = `(orderAmountMinor * rateBps + 5000) / 10000`, using integer half-up rounding. The rate and currency are copied onto the commission when it is created.

`GET /api/v1/config` exposes the active currency, rate, and demo product price. Clients format money from those values.

## Roles

| Role | Can do |
| --- | --- |
| AFFILIATE | Register, read own referral code, referrals, commissions, and payouts, update own name and payout label |
| AFFILIATE_MANAGER | Read staff lists, record a conversion, approve or reject a pending commission |
| FINANCE | Read staff lists, pay approved commissions for one affiliate |
| ADMIN | Manager actions and finance actions |

Public registration always creates an affiliate. The role cannot be sent by the client.

## Commission and payout states

`PENDING` ? `APPROVED` ? `IN_PAYOUT` ? `PAID`

`PENDING` ? `REJECTED` is terminal.

A payout is simulated and labelled `simulated: true`. A valid payout request completes as `PAID`. Paying the same commission again returns a conflict. Sending the same `idempotencyKey` returns the original payout. Two finance requests cannot both claim one commission: the claim is a conditional database update from `APPROVED` with an empty payout id.

Rejected commissions are not payable. A commission amount cannot be edited from the client.

## Main endpoints

Success responses use `{ success, message, data, meta? }`.

Errors use `{ success: false, error: { code, message, details }, requestId }`.

| Method | Path | Who |
| --- | --- | --- |
| POST | `/api/v1/auth/register` | Public |
| POST | `/api/v1/auth/login` | Public |
| POST | `/api/v1/auth/refresh` | Refresh token |
| POST | `/api/v1/auth/logout` | Refresh token |
| GET | `/api/v1/auth/me` | Any signed-in user |
| GET | `/api/v1/config` | Public |
| GET | `/api/v1/me/summary` | Affiliate |
| GET | `/api/v1/me/referral` | Affiliate |
| PATCH | `/api/v1/me/profile` | Affiliate |
| GET | `/api/v1/me/referrals` | Affiliate |
| GET | `/api/v1/me/commissions` | Affiliate |
| GET | `/api/v1/me/payouts` | Affiliate |
| GET | `/api/v1/affiliates` | Staff |
| GET | `/api/v1/affiliates/:id` | Staff |
| POST | `/api/v1/conversions` | Manager, admin |
| GET | `/api/v1/referrals` | Staff |
| GET | `/api/v1/commissions` | Staff |
| POST | `/api/v1/commissions/:id/approve` | Manager, admin |
| POST | `/api/v1/commissions/:id/reject` | Manager, admin |
| GET | `/api/v1/payouts/eligible?affiliateId=` | Finance, admin |
| POST | `/api/v1/payouts` | Finance, admin |
| GET | `/api/v1/payouts` | Finance, admin |
| GET | `/api/v1/dashboard/summary` | Staff |
| POST | `/api/v1/demo/orders` | Public checkout page |

List endpoints accept `page`, `limit` (max 100), and an allowlisted `sort` such as `-createdAt`.

Send `Authorization: Bearer <accessToken>` for protected routes.

Payout body:

```json
{
  "affiliateId": "24 character id",
  "commissionIds": ["24 character id"],
  "idempotencyKey": "uuid"
}
```

## Tests

```bash
npm test
```

Tests use an in-memory MongoDB server and do not call the database in `.env`.

## Limitations

- Payouts are simulated. No bank or card transfer is made.
- The dummy checkout page is the dashboard route `/r/[code]`. It uses `POST /api/v1/demo/orders`.
- Rate limits are stored in memory and apply to a single API process.
- A crash while a payout is in `IN_PAYOUT` can leave a commission claimed until it is repaired. The simulator itself does not call an external provider.
- Refresh tokens are bearer tokens. The dashboard must not put them in local storage.
