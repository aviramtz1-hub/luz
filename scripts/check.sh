#!/usr/bin/env bash
# Quick sanity check that the site page is not broken.
# Verifies index.html exists and is non-empty, and that every inline
# <script> block (and the plain .js files) parse with node --check.
set -u
cd "$(dirname "$0")/.." || exit 1

fail() { echo "check.sh: $1" >&2; exit 2; }

[ -s index.html ] || fail "index.html is missing or empty"
grep -qi '</html>' index.html || fail "index.html has no closing </html> tag"

tmp=$(mktemp -d) || fail "cannot create temp dir"
trap 'rm -rf "$tmp"' EXIT

node -e '
const fs = require("fs");
const html = fs.readFileSync("index.html", "utf8");
const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
let m, n = 0;
while ((m = re.exec(html))) {
  if (/\bsrc\s*=/i.test(m[1]) || /type\s*=\s*["\x27]?(application\/json|text\/template)/i.test(m[1])) continue;
  fs.writeFileSync(process.argv[1] + "/inline-" + (++n) + ".js", m[2]);
}
if (!n) { console.error("no inline scripts found"); process.exit(1); }
' "$tmp" || fail "could not extract inline scripts from index.html"

for f in "$tmp"/*.js config.js sw.js; do
  [ -f "$f" ] || continue
  out=$(node --check "$f" 2>&1) || fail "JavaScript syntax error in ${f##*/}:
$out"
done

echo "check.sh: OK"
