# TODO

## V2.5

- **Key-rotation discovery:** agents at scale need a stable signed manifest
  of which `oracle-keys.json` to trust before trusting the keys inside it.
  Candidate hardening: `.well-known` TLS-pinned bootstrap, registry-of-registries,
  or signed key-registry index. V2.5 territory alongside x402 + `/v5/status`
  integration.
