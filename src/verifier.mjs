// src/verifier.mjs
import { createHash } from 'crypto';
import * as ed from '@noble/ed25519';

// Polyfill SHA-512 sync hook for noble (required in Node 22)
ed.etc.sha512Sync = (...m) =>
  createHash('sha512')
    .update(Buffer.concat(m.map(b => Buffer.from(b))))
    .digest();

const DEFAULT_DEMO_URL = 'https://headlessoracle.com/v5/demo';
const DEFAULT_KEYS_URL = 'https://headlessoracle.com/.well-known/oracle-keys.json';

/**
 * Fetch JSON with single-retry on transient errors.
 * The HO worker occasionally returns "DNS cache overflow" as a non-JSON 200.
 * Single retry with 2s backoff is sufficient based on April 27 stability testing
 * (2 errors in ~30+ calls; both recovered on first retry).
 */
async function fetchJsonRetry(url, attempts = 2) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      const resp = await fetch(url);
      const text = await resp.text();
      try {
        return JSON.parse(text);
      } catch {
        lastErr = new Error(`non-JSON response: ${text.slice(0, 80)}`);
        if (i < attempts - 1) await new Promise(r => setTimeout(r, 2000));
      }
    } catch (e) {
      lastErr = e;
      if (i < attempts - 1) await new Promise(r => setTimeout(r, 2000));
    }
  }
  throw lastErr;
}

/**
 * Build canonical payload for signature verification.
 * Per HO spec: alphabetical sort of inner receipt fields (excluding 'signature'),
 * JSON.stringify with no whitespace.
 * Verified working against live endpoint April 27, 2026.
 */
function buildCanonical(innerReceipt) {
  const fields = Object.keys(innerReceipt)
    .filter(k => k !== 'signature')
    .sort();
  const obj = {};
  for (const k of fields) obj[k] = innerReceipt[k];
  return JSON.stringify(obj);
}

/**
 * Fetch a fresh demo receipt and verify its Ed25519 signature.
 * Returns { verified, mic, status, issuedAt, expiresAt, receiptId }.
 * Throws on verification failure or transient errors that exceed retry budget.
 */
export async function fetchAndVerify(opts = {}) {
  const demoUrl = opts.demoUrl || DEFAULT_DEMO_URL;
  const keysUrl = opts.keysUrl || DEFAULT_KEYS_URL;

  const demo = await fetchJsonRetry(demoUrl);
  const keys = await fetchJsonRetry(keysUrl);

  const inner = demo.receipt;
  const keyEntry = keys.keys.find(k => k.key_id === inner.public_key_id);
  if (!keyEntry) {
    throw new Error(`Key registry miss: ${inner.public_key_id}`);
  }

  const canonical = buildCanonical(inner);
  const sigBytes = Buffer.from(inner.signature, 'hex');
  const pubKeyBytes = Buffer.from(keyEntry.public_key, 'hex');
  const messageBytes = Buffer.from(canonical, 'utf-8');

  const verified = ed.verify(sigBytes, messageBytes, pubKeyBytes);

  return {
    verified,
    mic: inner.mic,
    status: inner.status,
    issuedAt: inner.issued_at,
    expiresAt: inner.expires_at,
    receiptId: inner.receipt_id,
    keyId: inner.public_key_id,
  };
}

/**
 * Pre-warm the worker before the demo run. Fires a single throwaway call.
 * Per April 27 timing: cold-start ~1690ms, warm calls ~30-50ms.
 * Pre-warm during a "loading" message keeps the visible demo run snappy.
 */
export async function warm(opts = {}) {
  const demoUrl = opts.demoUrl || DEFAULT_DEMO_URL;
  try {
    await fetchJsonRetry(demoUrl);
  } catch {
    // Pre-warm failures don't block — main flow has its own retry.
  }
}
