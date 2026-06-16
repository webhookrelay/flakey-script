#!/usr/bin/env bash
#
# Send a batch of sample webhooks to a Webhook Relay endpoint so you can watch
# them converge on "delivered" in the dashboard and on http://localhost:3000.
#
# Usage:
#   ./send.sh https://<your-bucket>.hooks.webhookrelay.com 20
#
set -euo pipefail

ENDPOINT="${1:-${WEBHOOK_ENDPOINT:?Pass the endpoint as the first arg or set WEBHOOK_ENDPOINT}}"
COUNT="${2:-10}"

echo "Sending $COUNT webhooks to $ENDPOINT"
for i in $(seq 1 "$COUNT"); do
  ID="evt-$(date +%s)-$i"
  curl -fsS -X POST "$ENDPOINT" \
    -H 'content-type: application/json' \
    -d "{\"type\":\"event\",\"id\":\"$ID\",\"data\":\"test\"}" \
    -o /dev/null -w "  queued %{http_code}  id=$ID\n" || true
done

echo "Done. Webhook Relay will keep retrying each one until it lands."
