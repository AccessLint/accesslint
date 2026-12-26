#!/usr/bin/env bash
# Downloads ACT test case index and HTML fixtures from w3c/wcag-act-rules.
# Run this script to fetch/update raw data, then run the TypeScript processor
# to build the final act-testcases.json:
#
#   scripts/download-act-fixtures.sh
#   npx tsx src/act/download-fixtures.ts

set -euo pipefail

GITHUB_RAW_BASE="https://raw.githubusercontent.com/w3c/wcag-act-rules/main/content-assets/wcag-act-rules"
OUTPUT_DIR="$(cd "$(dirname "$0")/.." && pwd)/act-fixtures"
INDEX_FILE="$OUTPUT_DIR/testcases-index.json"
HTML_DIR="$OUTPUT_DIR/html"

mkdir -p "$HTML_DIR"
staging=$(mktemp -d "$OUTPUT_DIR/.download.XXXXXX")
trap 'rm -rf "$staging"' EXIT

# 1. Download testcases index
echo "Downloading ACT testcases index..."
curl -sfL --retry 2 --retry-delay 3 --max-time 20 \
  "$GITHUB_RAW_BASE/testcases.json" -o "$staging/index.json"

# 2. Download HTML fixtures for each test case URL in the index
echo "Downloading HTML fixtures..."
downloaded=0
failed=0
skipped=0

# Extract URLs from the index
urls=$(node --input-type=module - "$staging/index.json" <<'NODE'
import { readFileSync } from 'node:fs';
const data = JSON.parse(readFileSync(process.argv[2], 'utf8'));
for (const tc of data.testcases) {
  if (tc.approved !== true) continue;
  const source = /^https:\/\/www\.w3\.org\/WAI\/content-assets\/wcag-act-rules\/testcases\/([a-z0-9]{6})\/([a-f0-9]{40})\.(?:html|xml|svg)$/.exec(tc.url);
  if (!source || source[1] !== tc.ruleId || source[2] !== tc.testcaseId) {
    throw new Error(`Invalid ACT source for ${tc.ruleId}/${tc.testcaseId}`);
  }
  console.log(tc.testcaseId + ' ' + tc.url);
}
NODE
)

if [ -z "$urls" ]; then
  echo "No approved ACT test cases in downloaded index" >&2
  exit 1
fi

total=$(echo "$urls" | wc -l | tr -d ' ')

while IFS=' ' read -r id url; do
  dest="$HTML_DIR/$id.html"

  if [ -f "$dest" ] && LC_ALL=C grep -q '[^[:space:]]' "$dest"; then
    skipped=$((skipped + 1))
    continue
  fi

  # Rewrite w3.org URLs to raw GitHub URLs
  github_url="${url/https:\/\/www.w3.org\/WAI\/content-assets\/wcag-act-rules\//$GITHUB_RAW_BASE/}"

  if curl -sfL --retry 2 --retry-delay 3 --max-time 20 "$github_url" -o "$staging/$id.html" &&
    LC_ALL=C grep -q '[^[:space:]]' "$staging/$id.html"; then
    mv "$staging/$id.html" "$dest"
    downloaded=$((downloaded + 1))
  else
    echo "Missing or empty ACT fixture $url" >&2
    failed=$((failed + 1))
  fi

  count=$((downloaded + failed + skipped))
  if [ $((count % 100)) -eq 0 ]; then
    echo "  Progress: $count/$total ($downloaded new, $skipped cached, $failed failed)"
  fi
done <<< "$urls"

echo "Done: $downloaded new, $skipped cached, $failed failed (total $total)"
if [ "$failed" -gt 0 ]; then
  exit 1
fi
mv "$staging/index.json" "$INDEX_FILE"
echo "Saved index to $INDEX_FILE"
