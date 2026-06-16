# flakey-script

A deliberately **unreliable** webhook receiver — the live demo behind [Webhook Relay's durable retries](https://webhookrelay.com/features/durable-retries/).

It fails on purpose so you can watch Webhook Relay refuse to give up: every webhook is retried, with exponential backoff, until it finally lands.

```
sender ──▶ Webhook Relay  ──(durable retries)──▶  tunnel  ──▶  flakey-script
                                                                ├─ ~80% of early attempts → 500
                                                                └─ same id, 1h later       → 200 (always)
```

## How it behaves

Send it a webhook like:

```json
{ "type": "event", "id": "xx-123", "data": "test" }
```

For each unique `id`:

- The **first time** an `id` is seen, the receiver remembers when.
- While that `id` is **younger than 1 hour**, the receiver returns `500` about **80%** of the time (and `200` the rest — the occasional lucky early success).
- Once that `id` is **at least 1 hour old**, it **always** returns `200`. This is the "endpoint has recovered" moment that lets Webhook Relay's retries finally succeed.
- Once an `id` has succeeded, every later retry for it is an **idempotent `200`** — it is never processed twice.

State is kept on the filesystem (`DATA_DIR/state.json`), so it survives restarts and you can watch every `id` converge on **delivered** over time — both here and in your Webhook Relay dashboard.

A live dashboard is served at [`http://localhost:3000`](http://localhost:3000):

| field | meaning |
| --- | --- |
| **Webhooks** | unique ids received |
| **Delivered** | ids that have succeeded at least once |
| **Retrying** | ids still failing (will be guaranteed to succeed once 1h old) |
| **Total attempts** | every delivery attempt, including the failed ones |

## Run it

You'll need a [Webhook Relay account](https://my.webhookrelay.com/register) (free) and the [`relay` CLI](https://webhookrelay.com/docs/installation/cli/) or the dashboard.

**1. Create a bucket** (a public endpoint to receive webhooks):

```bash
relay bucket create durable-demo
```

**2. Create a tunnel** that exposes this app's port to Webhook Relay. The destination is the compose service name:

```bash
relay tunnel create flakey-demo -d http://flakey-script:3000 -c flexible -r eu
# note the assigned host, e.g. 01abc….webrelay.io
```

**3. Point the bucket's output at the tunnel** and turn on durable retries (dashboard → bucket → Outputs → add a public destination `https://01abc….webrelay.io` → Retries → choose a schedule).

**4. Create an agent token** at https://my.webhookrelay.com/tokens and drop it into `.env`:

```bash
cp .env.example .env
# fill in RELAY_KEY / RELAY_SECRET, set TUNNELS=flakey-demo
```

**5. Start everything:**

```bash
docker compose up -d --build
```

**6. Send some webhooks** at the bucket's input endpoint and watch them converge:

```bash
./send.sh https://<your-bucket>.hooks.webhookrelay.com 20
open http://localhost:3000        # local dashboard
```

Now stop fighting it — turn your laptop off for a while if you like. Webhook Relay treats that as just another outage and keeps the retries queued; when the app comes back (and the ids are old enough) everything lands.

## Keep it running: the producer

To keep the dashboard alive with a steady stream of traffic converging over time, run the optional **producer** container. It POSTs a fresh webhook to your bucket endpoint on an interval (default every 30s) and auto-stops after a few days.

```bash
# set WEBHOOK_ENDPOINT (and optionally PRODUCER_* vars) in .env, then:
docker compose --profile producer up -d
docker compose logs -f producer
```

| env var | default | description |
| --- | --- | --- |
| `WEBHOOK_ENDPOINT` | — | bucket input URL to send to (required) |
| `PRODUCER_INTERVAL_MS` | `30000` | delay between webhooks (30s) |
| `PRODUCER_BATCH_SIZE` | `1` | webhooks per tick |
| `PRODUCER_STOP_AFTER_HOURS` | `72` | auto-stop after ~3 days (`0` = forever) |

## Configuration

| env var | default | description |
| --- | --- | --- |
| `PORT` | `3000` | listen port |
| `DATA_DIR` | `/data` | where `state.json` is written |
| `FAILURE_RATE` | `0.8` | fraction of early attempts that fail |
| `RECOVERY_AFTER_MS` | `3600000` | age at which an id is guaranteed to succeed (1h) |

To see a full cycle in seconds instead of an hour, run locally with a short window:

```bash
RECOVERY_AFTER_MS=20000 FAILURE_RATE=0.8 npm start
```

## Endpoints

| method | path | purpose |
| --- | --- | --- |
| `POST` | `/` | receive a webhook (the flaky one) |
| `GET` | `/` | live HTML dashboard |
| `GET` | `/api/state` | JSON summary + per-id state |
| `GET` | `/healthz` | health check |
| `POST` | `/admin/reset` | clear all state |

## License

MIT
