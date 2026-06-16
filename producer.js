'use strict';

/*
 * producer — a steady stream of sample webhooks for the durable-retries demo.
 *
 * It POSTs events like {"type":"event","id":"evt-…","data":"test"} to a Webhook
 * Relay endpoint on an interval, so the dashboard always has fresh traffic
 * converging on "delivered" over time. Each id is unique, so the flakey
 * receiver fails ~80% of early attempts and Webhook Relay's durable retries
 * carry every one across the line.
 *
 * Env:
 *   TARGET_URL          (required) the Webhook Relay input endpoint to send to
 *   INTERVAL_MS         delay between sends (default 30000 = every 30s)
 *   BATCH_SIZE          webhooks per tick (default 1)
 *   STOP_AFTER_HOURS    auto-stop after this long; 0 = run forever (default 72 = 3 days)
 */

const TARGET_URL = process.env.TARGET_URL;
const INTERVAL_MS = parseInt(process.env.INTERVAL_MS || '30000', 10);
const BATCH_SIZE = Math.max(1, parseInt(process.env.BATCH_SIZE || '1', 10));
const STOP_AFTER_HOURS = parseFloat(process.env.STOP_AFTER_HOURS || '72');

if (!TARGET_URL) {
  console.error('TARGET_URL is required (the Webhook Relay input endpoint to send to).');
  process.exit(1);
}

const startedAt = Date.now();
let seq = 0;
let sent = 0;
let accepted = 0;
let errors = 0;

async function sendOne() {
  seq += 1;
  const id = `evt-${Date.now()}-${seq}`;
  const body = JSON.stringify({ type: 'event', id, data: 'test' });
  try {
    const res = await fetch(TARGET_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    });
    sent += 1;
    if (res.ok) accepted += 1; else errors += 1;
    console.log(`${new Date().toISOString()} → ${res.status} id=${id}  (sent=${sent} accepted=${accepted})`);
  } catch (err) {
    sent += 1;
    errors += 1;
    console.error(`${new Date().toISOString()} ✗ send failed id=${id}: ${err.message}`);
  }
}

function uptimeHours() {
  return (Date.now() - startedAt) / 3_600_000;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function shutdown(reason) {
  console.log(`producer stopping (${reason}). sent=${sent} accepted=${accepted} errors=${errors} over ${uptimeHours().toFixed(2)}h.`);
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

console.log(`producer starting → ${TARGET_URL}`);
console.log(`  interval=${INTERVAL_MS}ms  batch=${BATCH_SIZE}  stop_after=${STOP_AFTER_HOURS}h`);

(async () => {
  while (true) {
    if (STOP_AFTER_HOURS > 0 && uptimeHours() >= STOP_AFTER_HOURS) {
      shutdown(`reached stop-after ${STOP_AFTER_HOURS}h`);
    }
    for (let i = 0; i < BATCH_SIZE; i++) await sendOne();
    await sleep(INTERVAL_MS);
  }
})();
