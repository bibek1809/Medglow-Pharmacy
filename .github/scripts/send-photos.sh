#!/usr/bin/env bash
# Sends the photos that are new or changed in this push to the website, one after the other.
set -uo pipefail
SITE=https://medglowpharmacy.com.np
REPORT=${GITHUB_STEP_SUMMARY:-/dev/stdout}

# After a forced push the older version can be missing: compare with the commit before this one.
git cat-file -e "${BEFORE:-none}^{commit}" 2>/dev/null || BEFORE=HEAD~1

pass() {
  curl -sSf --retry 3 -H "Authorization: Bearer $ACTIONS_ID_TOKEN_REQUEST_TOKEN" "$ACTIONS_ID_TOKEN_REQUEST_URL&audience=$SITE" | jq -r .value
}
# send <method> <curl options...>: prints the answer, then the status number on the last line
send() {
  local method=$1; shift
  curl -sS -X "$method" --max-time 90 --retry 5 --retry-delay 20 --retry-connrefused -w '\n%{http_code}' -H "Authorization: Bearer $(pass)" "$@" "$SITE/api/photo-upload"
}

saved=0 failed=0
while IFS= read -r -d '' file; do
  name=${file##*/}
  case "${name,,}" in *.jpg|*.jpeg|*.png|*.webp) ;; *) echo "- Skipped, not a photo: $name" >> "$REPORT"; continue ;; esac
  answer=$(send POST -H "X-Photo-Name: $(jq -rn --arg name "$name" '$name|@uri')" -H 'Content-Type: application/octet-stream' --data-binary "@$file")
  status=${answer##*$'\n'}
  if [ "$status" = 200 ]; then
    saved=$((saved + 1)); note=$(jq -r '.note // empty' <<< "${answer%$'\n'*}" 2>/dev/null)
    echo "- Saved: $name${note:+ ($note)}" >> "$REPORT"
  else
    failed=$((failed + 1)); why=$(jq -r '.error // empty' <<< "${answer%$'\n'*}" 2>/dev/null)
    echo "- NOT saved: $name (${why:-the website answered $status})" >> "$REPORT"
  fi
  sleep 1 # the website accepts 120 requests a minute
done < <(git diff -z --name-only --no-renames --diff-filter=AM "$BEFORE" HEAD -- public/products)

if [ "$saved" -gt 0 ]; then
  answer=$(send PUT)
  [ "${answer##*$'\n'}" = 200 ] || { failed=$((failed + 1)); echo "- The photos are saved, but the website did not refresh. Press \"Find photos in storage\" in Admin > Products." >> "$REPORT"; }
fi
echo "$saved photos saved, $failed problems." | tee -a "$REPORT"
[ "$failed" -eq 0 ]
