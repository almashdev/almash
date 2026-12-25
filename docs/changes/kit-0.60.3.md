# Kit 0.60.3: a refund asked for again returns the first one (REQ-057)

- `adapter.refund()` with Airwallex looks for a refund with the same key first and returns it. Before, a full refund asked for again after a lost answer said "greater than the charge", so staff could not see that the money had gone back. The same key with another amount is refused.
- `airwallexRefundOf` is exported: a brand can read the refunds Airwallex lists the same way the kit does.

No data changed. A brand takes it with the version bump. It helps only where asking again uses the same key: Ajar and AdRunners do; CleanGuys and Boook make a new key each time and need their own change.
