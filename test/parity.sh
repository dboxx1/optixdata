#!/usr/bin/env bash
# Proves the shared engine still builds ScaffoldData exactly as ScaffoldData's own repo does.
#   test/parity.sh /path/to/scaffolddata
# Builds ScaffoldData from its own repo, then through this engine (test/scaffold.config.mjs) from the same data,
# and lists every file that differs. Expected differences: assets/dash.js (the calculator tile is optional here),
# assets/firm.js (regulator placeholders), and whatever engine fixes have landed since (see the commit log).
set -euo pipefail
SD=${1:?path to a scaffolddata checkout}
HERE=$(cd "$(dirname "$0")/.." && pwd)
T=$(mktemp -d)
(cd "$SD" && node build.mjs >/dev/null && mv dist "$T/orig")
mkdir -p "$T/eng" && ln -s "$(cd "$SD" && pwd)/data" "$T/eng/data"
node "$HERE/build.mjs" --config "$HERE/test/scaffold.config.mjs" --dir "$T/eng" >/dev/null
diff -rq "$T/orig" "$T/eng/dist" || true
echo "files compared: $(find "$T/orig" -type f | wc -l)"
