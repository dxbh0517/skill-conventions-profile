#!/usr/bin/env bash
# validate-profile.mjs and the YAML-subset parser.
set -uo pipefail
# shellcheck source=tests/lib.sh
. "$(dirname "$0")/lib.sh"
V="$ROOT/skills/conventions-profile/scripts/validate-profile.mjs"

check "example profile is valid" node "$V" "$ROOT/tests/fixtures/profile.example.yaml" --no-fs
check_not "missing file exits non-zero" node "$V" "$TMP/nope.yaml"

sed 's/^version: 1/version: 2/' "$ROOT/tests/fixtures/profile.example.yaml" > "$TMP/v2.yaml"
check_not "wrong version rejected" node "$V" "$TMP/v2.yaml" --no-fs

sed 's/  provider: vercel /  provider: heroku /' "$ROOT/tests/fixtures/profile.example.yaml" > "$TMP/enum.yaml"
check_not "unknown hosting provider rejected" node "$V" "$TMP/enum.yaml" --no-fs

sed 's#  key_prefix: "{name}:{env}:"#  key_prefix: "{name}:"#' "$ROOT/tests/fixtures/profile.example.yaml" > "$TMP/prefix.yaml"
check_not "shared nonprod cache without {env} rejected" node "$V" "$TMP/prefix.yaml" --no-fs

sed 's#  migrate_on_deploy: \[production, staging\]#  migrate_on_deploy: [production, preview]#; s#  preview: branch-per-preview#  preview: shared-nonprod#' "$ROOT/tests/fixtures/profile.example.yaml" > "$TMP/mig.yaml"
check_not "preview migrations without own database rejected" node "$V" "$TMP/mig.yaml" --no-fs

cp "$ROOT/tests/fixtures/profile.example.yaml" "$TMP/secret.yaml"
printf 'extra:\n  api_token: "abcdefghijklmnopqrstuvwxyz123456"\n' >> "$TMP/secret.yaml"
out="$(node "$V" "$TMP/secret.yaml" --no-fs 2>&1)"
check_not "secret-looking value rejected" node "$V" "$TMP/secret.yaml" --no-fs
if grep -q abcdefghijklmnop <<<"$out"; then bad "secret value not printed"; else ok "secret value not printed"; fi

cp "$ROOT/tests/fixtures/profile.example.yaml" "$TMP/url.yaml"
printf 'extra:\n  db: "postgres://u:hunter2@db.example.com/app"\n' >> "$TMP/url.yaml"
check_not "hosted connection string rejected" node "$V" "$TMP/url.yaml" --no-fs

sed 's#  postgres: { host: 127.0.0.1,#  postgres: { host: 10.0.0.5,#' "$ROOT/tests/fixtures/profile.example.yaml" > "$TMP/lo.yaml"
check_not "non-loopback local service rejected" node "$V" "$TMP/lo.yaml" --no-fs

printf 'version: 1\nbad:\n\t- tab\n' > "$TMP/tab.yaml"
check_not "tabs rejected by parser" node "$V" "$TMP/tab.yaml" --no-fs

# Parser behaviour
cat > "$TMP/p.mjs" <<JS
import { parseYaml } from "$ROOT/skills/conventions-profile/scripts/profile-lib.mjs";
const y = parseYaml([
  "a: 1", "b: \"x # not a comment\"  # comment", "c: [x, 'y z', {k: v}]", "d:", "  - e: 1", "    f: two", "  - plain",
  "g: http://h:1/p", "h:", "- i", "- j", "k: {x: [1, 2], y: \"q\"}", "l: don't", "m:", "  n: ~",
].join("\n"));
const ok = y.a === 1 && y.b === "x # not a comment" && y.c[1] === "y z" && y.c[2].k === "v" && y.d[0].f === "two" && y.d[1] === "plain"
  && y.g === "http://h:1/p" && y.h.join() === "i,j" && y.k.x[1] === 2 && y.l === "don't" && y.m.n === null;
process.exit(ok ? 0 : 1);
JS
check "parser handles the profile subset" node "$TMP/p.mjs"
printf 'import { parseYaml } from "%s/skills/conventions-profile/scripts/profile-lib.mjs";\ntry { parseYaml("a: |\\n  x"); process.exit(1) } catch { process.exit(0) }\n' "$ROOT" > "$TMP/q.mjs"
check "parser refuses block scalars" node "$TMP/q.mjs"
finish
