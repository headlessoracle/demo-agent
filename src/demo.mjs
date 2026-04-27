#!/usr/bin/env node
// src/demo.mjs
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { fetchAndVerify, warm } from './verifier.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const trade = JSON.parse(readFileSync(join(__dirname, 'fixtures/sample-trade.json'), 'utf-8'));

const args = process.argv.slice(2);
const skipWarm = args.includes('--no-warm');
const verbose = args.includes('--verbose');

function log(msg) { console.log(msg); }
function logVerbose(msg) { if (verbose) console.log(`  [verbose] ${msg}`); }

log('');
log('━━━ Headless Oracle demo agent ━━━');
log('');
log('Scenario: an autonomous trading agent considers executing a market order.');
log('Before acting, the agent verifies that the target exchange is currently OPEN');
log('via a cryptographically-signed market-state attestation from Headless Oracle.');
log('');
log(`Proposed trade: ${trade.action} ${trade.quantity} ${trade.symbol} on ${trade.mic}`);
log('');

if (!skipWarm) {
  log('Pre-warming oracle endpoint…');
  await warm();
}

log('Fetching env-state attestation from headlessoracle.com/v5/demo…');

let result;
try {
  result = await fetchAndVerify();
} catch (e) {
  log('');
  log(`✗ FAIL-CLOSED: oracle fetch or verification error: ${e.message}`);
  log('  Action HALTED. Agent will not proceed without a verified receipt.');
  process.exit(2);
}

logVerbose(`receipt_id: ${result.receiptId}`);
logVerbose(`key_id: ${result.keyId}`);
logVerbose(`issued_at: ${result.issuedAt}`);
logVerbose(`expires_at: ${result.expiresAt}`);

log('');
if (!result.verified) {
  log('✗ FAIL-CLOSED: Ed25519 signature did not verify against published key.');
  log('  Action HALTED. The receipt is not authentic.');
  process.exit(2);
}

log(`✓ Receipt verified: ${result.mic} status = ${result.status}`);
log(`  Issued ${result.issuedAt}, expires ${result.expiresAt}`);
log(`  Signed by key ${result.keyId} (Ed25519)`);
log('');

if (result.status === 'OPEN') {
  log(`✓ EXECUTE: ${trade.mic} is OPEN. Agent proceeds with: ${trade.action} ${trade.quantity} ${trade.symbol}`);
  log('  (This is a simulation — no actual order is placed.)');
  process.exit(0);
} else {
  log(`✗ FAIL-CLOSED: ${trade.mic} is ${result.status}. Agent HALTS.`);
  log('  The market is not open for execution. The action will not proceed.');
  log('  This is the env-state primitive working as designed: cryptographic awareness');
  log('  of external state at the moment of action prevents execution into invalid state.');
  process.exit(1);
}
