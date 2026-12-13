#!/usr/bin/env bash
# Regression test for qwen-429-reclassify.ts.
# A fake openai-completions provider returns HTTP 429 with Qwen's TPM throttle wording
# ("Allocated quota exceeded", code insufficient_quota) on the first request, then a
# normal completion. Without the extension the turn aborts; with it, pi retries and
# the turn succeeds (2 requests served).
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
EXT="$HERE/../../extensions/qwen-429-reclassify.ts"
DIR=$(mktemp -d)
mkdir -p "$DIR/extensions"
cp "$HERE/fake-provider.ts" "$DIR/extensions/"
cp "$HERE/settings.json" "$DIR/settings.json"
python3 "$HERE/server.py" "$DIR/count" &
SRV=$!
trap 'kill "$SRV" 2>/dev/null || true; rm -rf "$DIR"' EXIT
sleep 1
echo "== control (no reclassify extension): expect 429 abort =="
rm -f "$DIR/count"
PI_CODING_AGENT_DIR="$DIR" pi -p "Reply OK only." 2>&1 | tail -1 || true
echo "== fixed (reclassify extension): expect OK after retry =="
ln -sf "$EXT" "$DIR/extensions/qwen-429-reclassify.ts"
rm -f "$DIR/count"
PI_CODING_AGENT_DIR="$DIR" pi -p "Reply OK only." 2>&1 | tail -1
echo "requests served (expect 2): $(cat "$DIR/count")"
