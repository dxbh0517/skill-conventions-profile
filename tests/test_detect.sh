#!/usr/bin/env bash
# detect-profile.sh on fixture checkouts; never prints env values.
set -uo pipefail
# shellcheck source=tests/lib.sh
. "$(dirname "$0")/lib.sh"
D="$ROOT/skills/conventions-profile/scripts/detect-profile.sh"
for n in alpha beta gamma; do
  mkdir -p "$TMP/code/products/$n"; git -C "$TMP/code/products/$n" init -q -b main
  git -C "$TMP/code/products/$n" remote add origin "git@github.com:someone/$n.git"
  : > "$TMP/code/products/$n/pnpm-lock.yaml"; printf '[tools]\nnode = "24"\n' > "$TMP/code/products/$n/mise.toml"
done
printf 'DATABASE_URL=postgres://u:topsecret@ep-a.us-east-1.aws.neon.tech/db\n' > "$TMP/code/products/alpha/.env.local"
out="$(bash "$D" --code-root "$TMP/code")"
if grep -q 'package_manager: pnpm' <<<"$out"; then ok "package manager detected"; else bad "package manager detected"; fi
if grep -q 'owner: someone' <<<"$out"; then ok "owner detected"; else bad "owner detected"; fi
if grep -q 'default_branch: main' <<<"$out"; then ok "branch detected"; else bad "branch detected"; fi
if grep -q 'provider: neon' <<<"$out"; then ok "database provider class detected"; else bad "database provider class detected"; fi
if grep -q topsecret <<<"$out"; then bad "env value not printed"; else ok "env value not printed"; fi
check_not "missing root fails" bash "$D" --code-root "$TMP/none"
finish
