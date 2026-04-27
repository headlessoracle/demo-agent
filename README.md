# demo-agent

A ~100-line demonstration of how an autonomous trading agent uses
[Headless Oracle](https://headlessoracle.com) to verify market-state
environment before executing a financial action.

This is the reference companion to PR #9 on
[agent-intent/verifiable-intent](https://github.com/agent-intent/verifiable-intent),
the open RFC proposing `environment.market_state` as a constraint type
in Mastercard's Verifiable Intent specification.

## What it does

The agent considers a simulated trade (`BUY 100 SPY on XNYS`). Before
executing, it fetches a cryptographically-signed market-state attestation
from Headless Oracle, verifies the Ed25519 signature against the
published oracle key, and decides whether to proceed.

- If the signature verifies and `status = OPEN`, the agent "executes"
  (simulation only — no actual order placed).
- If the signature verifies and `status = CLOSED`, the agent halts.
- If the signature does not verify, the agent halts.

The fail-closed behavior is the load-bearing primitive: the agent will
not act without a cryptographically verified receipt.

## Run it

```
npm install
npm run demo
```

Add `--verbose` (or run `npm run demo:verbose`) to see the receipt
internals (receipt ID, key ID, issuance/expiry timestamps).

Requires Node.js 22 or newer (uses native `fetch`).

## What you're looking at

The agent's full source is `src/demo.mjs` (~70 lines).
The verification module is `src/verifier.mjs` (~80 lines).
That's the entire agent.

The verification reconstructs a canonical payload from the inner
receipt object (alphabetical field sort, `JSON.stringify` with no
whitespace, `signature` field excluded), then verifies the Ed25519
signature against the public key published at
`https://headlessoracle.com/.well-known/oracle-keys.json`.

You can run this against the live Headless Oracle endpoint right now.
The signature verifies. The status reflects real exchange hours.

## Exit codes

| Code | Meaning                                                |
|------|--------------------------------------------------------|
| 0    | Receipt verified, market OPEN, trade "executed"        |
| 1    | Receipt verified, market CLOSED, agent halted          |
| 2    | Verification failed or upstream error, agent halted    |

## Why this matters

Identity, payment, governance, and user-control primitives don't
answer the question "is the world in the right state for this action
to be valid at all." Environment-state attestation does. See
["The Trust Primitive: Why Agent Commerce Needs Environment-State
Attestation"](https://headlessoracle.com/essays/environment-state-attestation)
for the architectural argument.

## Out of scope

This binary uses the free `/v5/demo` endpoint. It does not yet
demonstrate x402 micropayment for `/v5/status`, ERC-7710 delegation,
or multi-exchange composition — those compose on top of the env-state
primitive and live in separate references.

## License

MIT.
