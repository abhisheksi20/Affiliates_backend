# How to use the affiliate platform

## Why this was built

The company runs an affiliate program and wants more people to join it. Growth is held up by the way the program is run today.

Three problems get in the way:

- Joining takes too much effort, so fewer people sign up.
- The affiliate team cannot reliably see which sales earned a commission, or release those commissions with confidence.
- The finance team cannot pay affiliates without chasing the same records and risking a double payment.

Version 1 is a working program that separates those jobs. An affiliate joins and promotes approved campaigns. The affiliate team checks each commission before it can be paid. Finance pays only what has already been released. A buyer completes a simple checkout. No one has to keep the story of a sale in a spreadsheet.

## How Version 1 solves those problems

**More people can join.** A new affiliate creates an account in the mobile app. They do not wait for someone to set them up. They still cannot promote a campaign until an admin says yes. That keeps signup open and keeps each offer under the company's control.

**Commissions are easier to track and release.** A sale counts only when a customer buys through a link the company has already approved for that affiliate and that campaign. The sale is recorded once and tied to the right person and the right campaign. The commission amount comes from the campaign's agreed rate, not from a number someone types in. It starts as pending. An affiliate manager looks at it and either releases it or refuses it and writes the reason. The amount cannot be changed. The affiliate can see where each commission stands.

**Finance pays from a clean list.** Finance does not decide whether a commission is valid. They see only commissions the affiliate team has released. They choose which ones to include and confirm the payout. The same commission cannot be paid a second time. In this first version the payout is recorded as paid, but money is not sent to a bank. The team can run the full process before real payments are added.

A personal share link was left out on purpose. If every affiliate had one general link, a sale would not be tied to a specific campaign or a specific approval. Campaign links keep growth and control together.

This guide covers Version 1 as it works today across the mobile app, the staff dashboard, and the buyer checkout page. Version 2 and Version 3 are later scope. They are not built.

People use three places:

- Affiliates use the mobile app.
- Affiliate managers, finance, and admins use the dashboard.
- Buyers use the checkout page opened from a campaign link. No payment is taken. The order and one pending commission are saved.

An affiliate account cannot sign in to the dashboard. A staff account cannot use the mobile app.

## Accounts

The API creates one admin from `ADMIN_EMAIL` and `ADMIN_PASSWORD` each time it starts. That admin signs in to the dashboard and creates everyone else under Users. The password is shown once, with a copy action, so it can be sent by email.

`npm run seed` is optional. It adds local demo staff, one affiliate, one demo campaign, and sample orders. It is not required for a hosted environment.

## Roles

| Role | Where they work | Responsibility |
| --- | --- | --- |
| Affiliate | Mobile app | Apply to open campaigns, share an approved campaign link, and read their own conversions, commissions, and payouts. |
| Affiliate manager | Dashboard | Look up affiliates, referrals, and commissions. Approve or reject a pending commission. A rejection needs a reason. |
| Finance | Dashboard | Look up the same records. Pay approved commissions for one affiliate with a simulated payout. |
| Admin | Dashboard | Everything a manager and a finance user can do, plus campaigns, campaign applications, and user accounts. |

Managers cannot pay commissions. Finance cannot approve or reject a commission. Only an admin can create campaigns, decide applications, or create users.

## Affiliate

1. Register in the mobile app with a name, email, password, and an optional payout label. Registration always creates an affiliate. A role cannot be chosen on this form.
2. Sign in. The Home screen shows referral, pending, approved, and paid totals.
3. Open Campaigns, then Discover. Only published campaigns that are inside their dates are listed.
4. Open a campaign and read the description, commission, dates, eligibility rules, and terms. Apply with an optional message. The application stays pending. There is no link yet.
5. Open My campaigns to filter by All, Pending, Approved, or Rejected. A rejection shows the reason. Reapply only while the campaign is still open.
6. After an admin approves the application, copy the campaign link from My campaigns or from the campaign screen. Copying again returns the same link. A second approval does not create a second link.
7. Share that link. The customer completes checkout. The conversion appears under Referrals. Commissions and Payouts show the later states.
8. Profile stores the name and payout label. It does not show a personal referral link.

There is no general referral link on the account. A purchase is attributed only through an approved campaign link. The affiliate's own email cannot be used as the customer email.

## Affiliate manager

Sign in on the dashboard.

- Overview shows staff totals.
- Affiliates lists people in the program and opens one affiliate's recent commissions.
- Referrals lists recorded conversions.
- Commissions lists amounts calculated by the API. Approve a pending commission, or reject it with a reason of at least 3 characters. The amount cannot be edited.

A manager does not create campaigns, decide who may promote a campaign, create users, or run payouts.

## Finance

Sign in on the dashboard. Overview, Affiliates, Referrals, and Commissions are visible. Payouts is the finance action.

1. Choose an affiliate who has approved commissions.
2. Select the commissions to include.
3. Confirm the simulated payout.

The payout is marked paid. No bank or card transfer happens. The same commission cannot be paid twice. Repeating the request with the same idempotency key returns the original payout.

Finance does not approve or reject commissions.

## Admin

Sign in on the dashboard. The admin sees every staff page, plus Campaigns, Applications, and Users.

### Create a campaign

Campaigns lists every campaign. Create campaign, at the top right, opens a separate form. Edit opens that same form and loads the campaign from the server. Back to campaigns returns to the list. On the form, enter the name, summary, description, category, commission, dates, eligibility rules, and terms, then save a draft.

- Percentage commission is a rate, such as 10 for 10 percent.
- Fixed commission is an amount in the configured currency.
- Eligibility rules are optional. A campaign can require a minimum order total, a minimum product price, or both. Both must pass. The amounts use the configured currency.
- Preview shows the affiliate view before anyone can see the campaign.
- Publish asks for confirmation. The server checks the campaign again before it goes live.

A new campaign starts as a draft. Affiliates do not see drafts. After publication, the name, summary, description, and category can still be edited. Commission, dates, terms, and eligibility stay locked. Pausing or resuming does not unlock them.

From a published campaign an admin can pause, resume, end, or archive it. Each of those actions, and publish, asks for confirmation. A note is optional. The latest note is kept with the campaign. A paused, ended, archived, future, or finished campaign does not take new applications. Ending is final except for archiving. An archived campaign stays as history and is hidden from the affiliate list.

Publishing a campaign does not approve any affiliate. Each affiliate still applies, and an admin still approves that application before a link exists.

The price of the demo product and the currency come from the API environment. The dashboard does not set the order price. Checkout uses that server price. If a rule fails, the order is still recorded and no commission is created. A commission that was already created keeps its original rate and amount.

### Review an application

Applications opens on pending requests. Search by affiliate name, email, or campaign name, and filter by status, campaign, and date.

Open a request to read the affiliate, the campaign rule, the optional message, and any earlier decision. Approve asks for confirmation and allows an optional internal note. Reject requires a reason. The affiliate sees the reason. The affiliate does not see the internal note.

Only a pending application can be decided. Approving or rejecting it again is refused. Approval creates one campaign link for that affiliate and that campaign.

### Create users

Users creates an affiliate manager, finance user, admin, or affiliate. The password must be 8 to 72 characters. For an affiliate, a payout label is optional. Copy the email and password and send them yourself. The list of accounts this admin created does not include passwords.

### Release commissions and record payouts

The admin can also approve or reject commissions and run a simulated payout, using the same screens as the manager and finance.

## Customer checkout

The customer opens `/r/[code]` from an approved campaign link.

The page shows the product, the server price, the referrer, and the campaign name. The customer enters a name and email and places the order. The button stays disabled while the order is saved. The confirmation shows the order id, the total, and the pending commission for the referrer. If the order does not meet the campaign rules, the confirmation says no commission was created.

The code in the link is the campaign code. It identifies both the affiliate and the campaign. Changing it to another person's code does not let the customer choose a different pair. An unknown code, a personal account code, or a closed campaign does not complete checkout.

One order creates one pending commission. The rate is the campaign rate, not a rate typed by the customer.

## Commission and payout states

`PENDING` to `APPROVED` to `IN_PAYOUT` to `PAID`.

`PENDING` to `REJECTED` stops the commission. A rejected commission cannot be paid.

Campaign application states are separate: `PENDING`, `APPROVED`, and `REJECTED`. Approving an application does not approve a commission. A commission is created only after a checkout, and a manager or admin releases it later.

## Version 1 features

These are in the application now.

- Affiliate registration and sign-in on the mobile app, with the session stored on the device.
- Staff sign-in on the dashboard. Affiliate accounts are turned away.
- Admin bootstrap from environment variables, and admin-only user creation. The new password is shown once.
- Campaigns start as drafts. An admin previews and publishes them, then can pause, resume, end, or archive them. After publication, only the name, summary, description, and category can change.
- Optional eligibility rules for a minimum order total and a minimum product price. Both rules must pass. A failed rule keeps the order and does not create a commission.
- Affiliate discovery of open campaigns, application with an optional message, and a pending, approved, or rejected status.
- One pending or approved application per affiliate and campaign. A rejected affiliate can apply again while the campaign is open.
- One campaign referral link after approval. The same link is returned on later copies.
- Public simulated checkout. The order stores the affiliate and the campaign. Self-referral is rejected.
- One pending commission per conversion, calculated on the server from the campaign rule.
- Manager or admin approval and rejection of commissions. Rejection requires a reason.
- Finance or admin simulated payout of approved commissions, with duplicate and concurrent payout protection.
- Affiliate views of conversions, commissions, and payouts.
- Staff views of affiliates, referrals, commissions, and payout history.
- Dashboard overview totals.
- Show and hide on password fields. Copy on the user-creation password, the shared account details, and the campaign link. Login screens do not have a copy icon.
- Input length and format checks on the clients, and sanitization on the API.

Not in Version 1: a personal share link, real payment collection, pixel tracking, server-to-server postbacks, a creative library, fraud scoring, support tickets, and commission disputes.

### Where campaign rules live

The API owns the campaign lifecycle and the eligibility rules. The dashboard asks the API which rules exist and which fields can be edited. It does not keep a second copy of that list.

- Editable-field rules decide which fields a status allows.
- The rule catalog names the two Version 1 checks, their labels, and the greater-than-or-equal operator.
- Validation rejects an unknown rule, a bad operator, or a bad amount before the campaign is saved.
- Evaluation runs at checkout against the server price. The customer cannot send a different total.

The demo store has one product. Today the order total and the product price are the same server amount, but they are checked separately so they can differ later.

### Future rule storage

A later version could move the rule definitions to a private versioned object store such as Amazon S3. A new file would be validated before it is used, cached in the API, and rolled back to the previous version if it is bad. The API would still enforce every decision. That store is not built, and Version 1 does not include an AWS dependency. Version 1 reads the rules from the application code.

## Future scope

Version 2 and Version 3 are not part of this build.

Keep conversions, commission transactions, fraud flags, support tickets, and dispute records as separate entities. Connect them by id. Do not fold them into one document.

### Version 2 — Advanced tracking and operations

Make tracking more reliable, support more than one tracking method, and give administrators tools to manage campaigns and investigate issues.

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
| Fraud detection | Basic validation, including self-referral rejection | Risk scoring and review | Evidence during investigations |
| Media creatives | — | Creative library | — |
| Operational escalations | Basic admin handling | Alerts and queues | Formal ticket escalation |
| Support tickets and disputes | — | Operational issue queues | Full resolution workflow |
