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

## Future scope

The current assignment is Version 1: campaigns, affiliate applications, campaign referral links, conversion attribution, commission calculation, and payout history. Version 2 and Version 3 are not part of this build.

Keep conversions, commission transactions, fraud flags, support tickets, and dispute records as separate entities. Connect them by id. Do not fold them into one document.

### Version 2 — Advanced tracking and operations

Make affiliate tracking more reliable, support more than one tracking method, and give administrators tools to manage campaigns and investigate issues.

1. Advanced conversion tracking
   - Pixel tracking for browser-side events.
   - Server-to-server postback tracking.
   - Click ids and conversion ids for attribution.
   - Attribution windows and duplicate-conversion prevention.
   - Tracking and attribution logs for debugging.
2. Fraud detection and prevention
   - Detect duplicate or suspicious conversions.
   - Identify self-referrals and abnormal click patterns.
   - Flag unusual conversion rates or repeated events.
   - Add risk scores and a manual review queue.
   - Keep a record of flagged activity and decisions.
3. Media and creative management
   - Upload and manage banners, images, text ads, and promotional assets.
   - Organize creatives by campaign and format.
   - Let affiliates preview and download approved assets.
   - Track creative usage and performance where that data exists.
4. Advanced analytics and reporting
   - Clicks, conversions, conversion rate, and commission reports.
   - Campaign, affiliate, and creative performance comparisons.
   - Date-range filtering and exportable reports.
   - Reconciliation between tracked conversions and advertiser orders.
5. Operational monitoring and escalations
   - Alerts for tracking failures and postback errors.
   - Flag conversions stuck in pending.
   - Retry failed processing jobs safely.
   - Admin queues for unresolved operational issues.
   - Audit logs for important actions.

Build Version 2 in this order:

1. Conversion tracking: click ids, attribution windows, deduplication, and reliable event processing.
2. Fraud detection, starting with rules and manual review.
3. Operational monitoring and reconciliation.
4. Analytics and reporting.
5. Media and creative management.

Add pixel or server-to-server tracking only when an advertiser needs that integration. Do not assume every campaign needs both.

### Version 3 — Affiliate support, disputes, and resolution

Give affiliates, advertisers, and administrators a clear path for disagreements, commission issues, and support requests.

1. Support tickets
   - Affiliates can raise a query or an issue.
   - Link a ticket to a campaign, conversion, commission, or payout.
   - Categorize tickets, set priority, and set status.
   - Administrators can assign a ticket to support staff.
2. Commission and conversion disputes
   - Dispute a missing conversion.
   - Challenge a rejected or reversed commission.
   - Report an incorrect commission calculation.
   - Attach evidence, such as an order reference or a screenshot.
   - Track the dispute through review and resolution.
3. Communication and evidence
   - Threaded messages between the affiliate and support.
   - Internal notes that affiliates cannot see.
   - Evidence attachments and timestamps.
   - Notify someone when a reply arrives or more information is requested.
4. Resolution workflow
   - Open, Under review, Awaiting information, then Resolved or Rejected.
   - Assign an owner and a deadline.
   - Record the final decision and the reason.
   - Escalate overdue or high-priority disputes.
   - Keep a complete audit trail.
5. Commission adjustments and resolution reporting
   - Apply an approved correction or reversal.
   - Store the adjustment separately from the original transaction.
   - Track how long disputes take and how they end.
   - Report recurring issues by campaign or advertiser.

### How the versions fit together

| Capability | Version 1 | Version 2 | Version 3 |
| --- | --- | --- | --- |
| Campaign management | Core | Advanced campaign operations | Dispute context |
| Affiliate applications and approval | Core | — | — |
| Referral links and conversion tracking | Campaign link and one conversion per order | Pixel, server-to-server, and stronger attribution | Evidence for disputes |
| Commission calculation | Campaign rules | Fraud checks and reconciliation | Corrections and adjustments |
| Analytics | Basic dashboard | Advanced reporting | Support and dispute metrics |
| Fraud detection | Basic validation | Risk scoring and review | Evidence during investigations |
| Media creatives | — | Creative library | — |
| Operational escalations | Basic admin handling | Alerts and queues | Formal ticket escalation |
| Support tickets and disputes | — | Operational issue queues | Full resolution workflow |
