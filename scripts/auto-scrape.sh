#!/usr/bin/env bash
# Run from cron in a dedicated checkout; requires bash, flock, node, npm and git.
set +x
set -euo pipefail
umask 077
cd "$(dirname "${BASH_SOURCE[0]}")/.."
# Load nvm so cron has node/npm in PATH
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
export PATH="$NVM_DIR/versions/node/v22.23.2/bin:$PATH"
mkdir -p logs
exec 9>logs/auto-scrape.lock
flock -n 9 || exit 0
exec >>"logs/auto-scrape-$(date +%F).log" 2>&1
say() { printf '[%s] %s\n' "$(date -Is)" "$*"; }

# Match the real Chrome UA used to obtain the Cloudflare clearance cookie.
export USCHESS_USER_AGENT="${USCHESS_USER_AGENT:-Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36}"

cooldown=${AUTO_SCRAPE_COOLDOWN_SECONDS:-900}
if [[ ! $cooldown =~ ^[0-9]{1,7}$ ]]; then
  say 'Invalid AUTO_SCRAPE_COOLDOWN_SECONDS.'
  exit 1
fi
now=$(date +%s)
if [[ -f logs/auto-scrape.retry-after ]]; then
  read -r retry_after < logs/auto-scrape.retry-after
  if [[ $retry_after =~ ^[0-9]+$ ]] && (( now < retry_after )); then
    exit 0
  fi
fi

# Never publish pre-existing edits or unrelated local commits. Do not pull/merge.
if [[ -n $(git status --porcelain) ]]; then
  say 'Skipped: checkout has uncommitted changes.'
  exit 0
fi
if ! git symbolic-ref -q HEAD >/dev/null || ! git rev-parse --verify '@{upstream}' >/dev/null 2>&1; then
  say 'Skipped: a branch with a configured upstream is required.'
  exit 1
fi
branch=$(git symbolic-ref --short HEAD)
remote=$(git config --get "branch.$branch.remote")
remote_ref=$(git config --get "branch.$branch.merge")
# Suppress git transport diagnostics: remote URLs can contain credentials.
if ! GIT_TERMINAL_PROMPT=0 git fetch --quiet "$remote" >/dev/null 2>&1; then
  say 'Fetch failed; no scrape or push attempted.'
  exit 1
fi
if [[ $(git rev-parse HEAD) != "$(git rev-parse '@{upstream}')" ]]; then
  say 'Skipped: HEAD differs from upstream; reconcile manually (or retry a failed push).'
  exit 1
fi

say 'Starting scrape.'
# Filter in memory before writing any subprocess output to disk. Disable verbose
# Playwright/Node debug output, which can include request headers.
if ! DEBUG= NODE_DEBUG= npm run scrape 2>&1 | node scripts/redact-scrape-log.mjs; then
  printf '%s\n' "$(( $(date +%s) + 10#$cooldown ))" > logs/auto-scrape.retry-after
  say "Scrape failed; cooling down for $cooldown seconds. No commit attempted."
  exit 1
fi
rm -f logs/auto-scrape.retry-after

json_paths=':(glob)public/data/**/*.json'
git add -- "$json_paths"
if git diff --cached --quiet -- "$json_paths"; then
  say 'Scrape complete; JSON unchanged.'
  exit 0
fi
# --only prevents any unrelated staged files from entering this commit.
if ! git commit --only -m 'Update scraped championship data' -- "$json_paths" >/dev/null 2>&1; then
  say 'Commit failed; inspect checkout manually.'
  exit 1
fi
if ! GIT_TERMINAL_PROMPT=0 git push "$remote" "HEAD:$remote_ref" >/dev/null 2>&1; then
  say 'Push failed; data commit retained locally. Retry git push manually.'
  exit 1
fi
say 'Committed and pushed changed JSON.'
