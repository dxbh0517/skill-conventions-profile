#!/usr/bin/env bash
# detect-profile.sh: read-only survey of a developer's existing repos to draft
# a conventions profile. Prints counts and a YAML draft; changes nothing.
#
# Usage: detect-profile.sh [--code-root DIR] [--depth N] [--cli]
#   --code-root DIR  folder that holds the projects (default: ~/code, else ~/src, ~/projects, ~/dev)
#   --depth N        how deep to look for git checkouts (default 3)
#   --cli            also ask logged-in CLIs (gh, glab, vercel, netlify, wrangler, flyctl)
#                    for the account login and team slugs (network; read-only commands)
# Never reads secret values: env files are classified by provider hostname
# pattern only, and only counts are printed.
set -euo pipefail

usage() { sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; }

root="" depth=3 cli=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --code-root) root="$2"; shift 2 ;;
    --depth) depth="$2"; shift 2 ;;
    --cli) cli=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "detect-profile: unknown argument $1" >&2; exit 2 ;;
  esac
done
if [[ -z $root ]]; then
  for c in "$HOME/code" "$HOME/src" "$HOME/projects" "$HOME/dev" "$HOME/Code"; do
    [[ -d $c ]] && { root="$c"; break; }
  done
fi
[[ -n $root && -d $root ]] || { echo "detect-profile: no code root found; pass --code-root" >&2; exit 2; }

# The counters are read through namerefs in bump/show/top, which shellcheck cannot follow.
# shellcheck disable=SC2034,SC2178
declare -A n_pm=() n_runner=() n_hooks=() n_ci=() n_host=() n_db=() n_cache=() n_branch=() n_owner=() n_githost=() n_node=() n_lic=() n_orm=() n_dirs=()
repos=0 spaces=0 upper=0 accents=0
bump() { local -n m="$1"; local k="$2"; m["$k"]=$(( ${m["$k"]:-0} + 1 )); }

while IFS= read -r gitdir; do
  r="$(dirname "$gitdir")"
  # linked worktrees have a .git file; count main checkouts only
  [[ -d $gitdir ]] || continue
  repos=$((repos + 1))
  b="$(basename "$r")"
  [[ $b == *" "* ]] && spaces=$((spaces + 1))
  [[ $b =~ [A-Z] ]] && upper=$((upper + 1))
  LC_ALL=C; [[ $b == *[![:print:]]* || $(printf '%s' "$b" | LC_ALL=C tr -d '\000-\177') != "" ]] && accents=$((accents + 1))
  rel="${r#"$root"/}"
  [[ $rel == */* ]] && bump n_dirs "${rel%%/*}"

  br="$(git -C "$r" symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>/dev/null || git -C "$r" symbolic-ref --quiet --short HEAD 2>/dev/null || echo detached)"
  bump n_branch "${br#origin/}"
  url="$(git -C "$r" remote get-url origin 2>/dev/null || true)"
  url="${url#*://}"; url="${url#*@}"; url="${url/://}"   # strip scheme/credentials, ssh colon -> slash
  if [[ -n $url ]]; then
    h="${url%%/*}"; rest="${url#*/}"; o="${rest%%/*}"
    bump n_githost "$h"; bump n_owner "$o"
  else
    bump n_githost "none"
  fi

  for f in pnpm-lock.yaml:pnpm package-lock.json:npm yarn.lock:yarn bun.lockb:bun bun.lock:bun uv.lock:uv poetry.lock:poetry Cargo.lock:cargo go.sum:go; do
    [[ -f $r/${f%%:*} ]] && bump n_pm "${f#*:}"
  done
  for f in mise.toml:mise .mise.toml:mise justfile:just Justfile:just Makefile:make Taskfile.yml:task; do
    [[ -f $r/${f%%:*} ]] && bump n_runner "${f#*:}"
  done
  for f in lefthook.yml:lefthook .lefthook.yml:lefthook .husky:husky .pre-commit-config.yaml:pre-commit; do
    [[ -e $r/${f%%:*} ]] && bump n_hooks "${f#*:}"
  done
  if [[ -d $r/.github/workflows ]]; then
    for w in "$r"/.github/workflows/*.y*ml; do [[ -f $w ]] && bump n_ci "github:$(basename "$w")"; done
  fi
  [[ -f $r/.gitlab-ci.yml ]] && bump n_ci "gitlab-ci"
  for f in .vercel:vercel vercel.json:vercel netlify.toml:netlify wrangler.toml:cloudflare wrangler.jsonc:cloudflare fly.toml:fly render.yaml:render; do
    [[ -e $r/${f%%:*} ]] && bump n_host "${f#*:}"
  done
  [[ -d $r/prisma ]] && bump n_orm prisma
  compgen -G "$r/drizzle.config.*" >/dev/null && bump n_orm drizzle
  [[ -f $r/alembic.ini ]] && bump n_orm alembic
  for e in "$r"/.env "$r"/.env.local "$r"/.env.development "$r"/.env.development.local "$r"/.env.example; do
    [[ -f $e ]] || continue
    grep -qiE '\.neon\.tech' "$e" && bump n_db neon
    grep -qiE 'supabase\.(co|com)' "$e" && bump n_db supabase
    grep -qiE 'psdb\.cloud|planetscale' "$e" && bump n_db planetscale
    grep -qiE '(localhost|127\.0\.0\.1):5[0-9]{3}' "$e" && bump n_db local-postgres
    grep -qiE 'upstash\.io' "$e" && bump n_cache upstash
    grep -qiE 'redis://(localhost|127\.0\.0\.1)' "$e" && bump n_cache local-redis
  done
  if [[ -f $r/mise.toml ]]; then v="$(sed -n 's/^node *= *"\{0,1\}\([0-9.]*\).*/\1/p' "$r/mise.toml" | head -1)"; [[ -n $v ]] && bump n_node "$v"; fi
  if [[ -f $r/.nvmrc ]]; then v="$(tr -d 'v \n' <"$r/.nvmrc" | cut -d. -f1)"; [[ -n $v ]] && bump n_node "$v"; fi
  if [[ -f $r/LICENSE ]]; then
    l="$(head -3 "$r/LICENSE" | tr '\n' ' ')"
    case "$l" in *MIT*) bump n_lic MIT ;; *Apache*) bump n_lic Apache-2.0 ;; *GNU*) bump n_lic GPL ;; *) bump n_lic other ;; esac
  else bump n_lic none; fi
done < <(find "$root" -mindepth 2 -maxdepth "$((depth + 1))" -name .git \( -type d -o -type f \) -not -path '*/node_modules/*' 2>/dev/null | sort)

show() { # name assoc-array
  # shellcheck disable=SC2178
  local -n m="$2"; local out="" k
  for k in "${!m[@]}"; do out+="${k}=${m[$k]}, "; done
  printf '#   %-14s %s\n' "$1" "${out%, }"
}
top() {
  # shellcheck disable=SC2178
  local -n m="$1"
  local best="" bn=-1 k
  local v
  for k in "${!m[@]}"; do v=${m[$k]}; if (( v > bn )); then best="$k"; bn=$v; fi; done
  printf '%s' "$best"
}

echo "# detect-profile: $repos git checkouts under $root (depth $depth)"
echo "# evidence (counts per repo):"
show "folders" n_dirs; show "branch" n_branch; show "git host" n_githost; show "owner" n_owner
show "pkg manager" n_pm; show "task runner" n_runner; show "hooks" n_hooks; show "ci" n_ci
show "hosting" n_host; show "database" n_db; show "cache" n_cache; show "orm" n_orm; show "node" n_node; show "license" n_lic
printf '#   %-14s %s with spaces, %s with capitals, %s non-ASCII\n' "folder names" "$spaces" "$upper" "$accents"

login="" teams=""
if [[ $cli -eq 1 ]]; then
  command -v gh >/dev/null && login="$(gh api user --jq .login 2>/dev/null || true)"
  if command -v vercel >/dev/null && command -v jq >/dev/null; then teams="$(vercel teams ls --format json 2>/dev/null | jq -r '.teams[]?.slug // empty' | tr '\n' ' ' || true)"; fi
  echo "#   gh login       ${login:-unknown}"
  echo "#   vercel teams   ${teams:-unknown}   (pick one slug for hosting.scope)"
fi

pm="$(top n_pm)"; runner="$(top n_runner)"; hooks="$(top n_hooks)"; host="$(top n_host)"
db="$(top n_db)"; cache="$(top n_cache)"; branch="$(top n_branch)"; owner="$(top n_owner)"; node="$(top n_node)"; orm="$(top n_orm)"
case "$(top n_githost)" in *gitlab*) githost=gitlab ;; *) githost=github ;; esac
case "$pm" in pnpm|npm|yarn|bun) lang=node ;; uv|poetry) lang=python ;; cargo) lang=rust ;; go) lang=go ;; *) lang=node ;; esac
[[ $db == local-postgres ]] && db=postgres
[[ $cache == local-redis ]] && cache=redis

cat <<EOF

# ---- draft (review every line; the most common choice wins, ties are arbitrary) ----
version: 1
paths:
  code_root: ${root/#$HOME/\~}
  default_tier: product           # ask: which tiers and folders do you want?
naming:
  pattern: "^[a-z][a-z0-9-]{1,38}[a-z0-9]$"   # $spaces folder(s) with spaces, $upper with capitals today
git:
  host: $githost
  owner: ${login:-${owner:-ASK}}
  default_branch: ${branch:-main}             # ask whether new repos should use main even if old ones use master
toolchain:
  language: $lang
  package_manager: ${pm:-ASK}
  versions: { node: "${node:-ASK}" }
  task_runner: ${runner:-scripts}
  hooks: ${hooks:-none}
hosting:
  provider: ${host:-none}
  scope: ${teams%% *}
database:
  provider: ${db:-none}
cache:
  provider: ${cache:-none}
stacks:
  orm: ${orm:-none}
EOF
