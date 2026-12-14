# 0005. Provider-independent payments

- Status: Accepted; provider choice open until the business entity's country is confirmed
- Date: 2026-12-14

## Decision

A payment adapter interface in `src/adapters/payments/types.ts` (`createCheckout`,
`cancelSubscription`, `verifyWebhook`, `parseEvent`) with one file per provider. Payme and
Click (merchant-callback model) for Uzbekistan; an international provider for foreign cards.
All providers feed one internal `payment_events` ledger, and entitlements change only from
events verified on the server. Payment status sent by the browser is never trusted.

Built in Phase 5. Whether Stripe accepts the business must be checked before then.
