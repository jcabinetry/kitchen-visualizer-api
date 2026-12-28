# KPM Customer Portal

## Access

- Existing Admin Hub: Customers → open a customer → Customer portal → Manage customer portal.
- Enable access, verify the owner's email, send the private invitation. It expires in 24 hours. Resend or reset if needed. An email-provider acceptance is not proof of inbox delivery.
- An existing owner email is never silently merged into another product account: select “Link to existing company portal” only after confirming the company and visualizer. Existing product company keys and creation identities stay unchanged.
- Customer login fallback: https://admin.kpmvisuals.com/customer-portal.html
- Preferred domain https://portal.kpmvisuals.com/ requires the externally managed DNS record and HTTPS verification. The fallback remains valid. Invitation links currently use the fallback.
- Owner invites individual employees; employee access excludes billing and team administration. Disable a departing employee. Suspending portal access revokes sessions without changing visualizer generation access or billing.

## Data and notifications

- Product accounts and usage counters stay in their existing product data stores. No preview counter is duplicated by the portal. Product IDs and creation timestamps are bound to the server-side portal assignment.
- The Floor integration accepts signed, short-lived, body-bound requests from the Cabinet/Admin backend. It does not accept customer-supplied company IDs as authorization.
- Inquiries are saved before email submission. Duplicate requests within 10 minutes reuse the saved lead; demo inquiries do not send real emails. Email status is provider acceptance, failure or partial acceptance, not delivery/read receipt.
- Homeowner photo sharing is opt-in; small JPEG copies are scoped to a lead and expire after 30 days. Lead contact and selection history is durable. The portal never exposes images on a public URL.
- Existing contractor notification email remains active. Additional owner/employee email and web push preferences are independent. A native Vercel cron checks linked accounts for new/unopened/uncontacted requests; delays depend on cron scheduling and account volume. No SMS provider or messaging charges are configured.
- Unopened: 15 min; uncontacted: 1 hour; overdue: 24 hours; owner escalation: 48 hours. Mark contacted, quoted, won or lost to stop reminder alerts.
- Supported browsers can install the portal and enable push. iOS requires opening from Home Screen on supported versions; push permission and actual delivery must be tested on a real device.
- Existing package allowances/plans and legacy keys remain unchanged; unrecognized Floor plans do not expose edition links until reviewed. Cabinet access preserves the existing edition options. Payment/plan changes, paid pack checkout and invoice downloads are not added by this release.
- The cron must use an existing production CRON_SECRET; only Vercel's authorized native schedule can call it. The VAPID keypair is generated and persisted server-side.

## Tests

From repo root: `node --experimental-vm-modules tests/customer-portal.test.cjs` and `node tests/customer-portal-dom.test.cjs`.
Optional browser fixture: `PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_PATH=/path/to/chromium node tests/customer-portal-ui.test.cjs`. It uses a local fixture backend only. No live customer emails, generation credits, payments or customer mutations are required.
Floor repo: `node --experimental-vm-modules tests/portal-product-auth.test.cjs`.
