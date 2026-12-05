# Profile schema (version 1)

YAML subset: maps, lists, one-line `[a, b]` / `{k: v}`, quoted strings,
comments. No anchors, tags or multi-line strings. Placeholders inside
strings: `{name}`, `{name_snake}`, `{tier}`, `{client}`, `{owner}`, `{env}`,
`{branch}`, `{dir}`, `{repo}`. Required fields are marked **R**.

## Contents

- [Identity and layout](#identity-and-layout)
- [Git](#git)
- [Toolchain and stacks](#toolchain-and-stacks)
- [CI](#ci)
- [Hosting](#hosting)
- [Database and cache](#database-and-cache)
- [Environments](#environments)
- [Local services, secrets, registry, licence](#local-services-secrets-registry-licence)
- [Templates and setup log](#templates-and-setup-log)

## Identity and layout

| Field | Values | Notes |
| --- | --- | --- |
| `version` **R** | `1` | |
| `owner.display_name` | text | copyright holder fallback |
| `paths.code_root` **R** | path | one short path without spaces; `~` allowed |
| `paths.default_tier` **R** | a tier key | |
| `paths.tiers.<tier>.dir` **R** | path under code_root | may contain `{client}` |
| `paths.tiers.<tier>.environments` | subset of `local, preview, staging, production` | `staging` here turns on staging steps |
| `paths.tiers.<tier>.visibility` | `private` `public` `internal` | repo default for the tier |
| `paths.tiers.<tier>.license` | SPDX id, `proprietary`, `none` | overrides `license.default` |
| `paths.tiers.<tier>.topics` | list | GitHub topics / GitLab topics; `client-{client}` makes `gh repo list --topic` a live registry view |
| `naming.pattern` **R** | regex | applied to the project name; folder = repo = hosting name by default |
| `naming.folder`, `.repo`, `.hosting_project`, `.database`, `.cache` | templates | must contain `{name}` |
| `naming.reserved` | list | names that are refused |

## Git

| Field | Values | Notes |
| --- | --- | --- |
| `git.host` **R** | `github` `gitlab` | |
| `git.owner` **R** | user or org | verify with the CLI |
| `git.owner_type` | `user` `org` | |
| `git.plan` **R** | GitHub `free pro team enterprise`; GitLab `free premium ultimate` | decides whether rulesets/branch protection can be applied to private repos |
| `git.default_branch` **R** | branch name | |
| `git.merge.squash_only`, `.delete_branch_on_merge` | bool | |
| `git.merge.squash_title` | `pr_title` `commit_or_pr_title` | |
| `git.dependency_updates` | `renovate` `dependabot` `none` | hosted apps use no CI minutes |
| `git.security_updates` | bool | vulnerability alerts + automated fixes |
| `git.branch_protection` | `auto` `rulesets` `none` | `auto` = only where the plan allows |
| `git.pr_template`, `.issue_templates`, `.codeowners` | bool | |
| `git.commit_convention` | `conventional` `none` | |
| `git.first_commit_message` | text | |

## Toolchain and stacks

| Field | Values |
| --- | --- |
| `toolchain.language` | `node python go rust other` |
| `toolchain.package_manager` **R** | `pnpm npm bun yarn uv poetry cargo go` (must fit the language) |
| `toolchain.package_manager_version` | quoted string |
| `toolchain.versions.<tool>` | quoted strings, e.g. `node: "24"` |
| `toolchain.task_runner` **R** | `mise just make scripts` |
| `toolchain.hooks` **R** | `lefthook husky pre-commit none` |
| `toolchain.secret_scanner` | `gitleaks trufflehog none` |
| `stacks.default` | preset name |
| `stacks.orm` | `prisma drizzle sqlalchemy none` |
| `stacks.presets.<name>.scaffold` | command with `{dir}`, `{pm}`, `{pmx}`, `{create}`, `{owner}`, `{name}` |
| `stacks.presets.<name>.framework` | hosting framework slug |

## CI

| Field | Values |
| --- | --- |
| `ci.provider` | `github-actions gitlab-ci none` |
| `ci.template` | file name in `templates.source`, or `builtin` |
| `ci.check_name` | job/check name the hosting gate waits for |
| `ci.monthly_minutes_budget` | number |

## Hosting

| Field | Values | Notes |
| --- | --- | --- |
| `hosting.provider` **R** | `vercel netlify cloudflare fly render none` | |
| `hosting.scope` | team/account slug | required unless provider is none |
| `hosting.plan` | per provider (Vercel `hobby pro enterprise`) | feature checks use it |
| `hosting.region`, `.production_branch`, `.node_version` | | |
| `hosting.preview_protection` | `standard all none` | |
| `hosting.automation_bypass` | bool | E2E against protected previews |
| `hosting.features.*` | bool: `deployment_checks custom_environments rolling_releases skew_protection web_analytics speed_insights observability_plus` | paid features warn on free plans |
| `hosting.domains.production`, `.staging` | template or empty | DNS always needs its own yes |

## Database and cache

| Field | Values | Notes |
| --- | --- | --- |
| `database.provider` **R** | `neon supabase planetscale postgres sqlite none` | |
| `database.provisioning` | `marketplace direct manual` | marketplace = through the hosting provider's integration (billing and env injection there) |
| `database.region` | provider or marketplace region code | |
| `database.production_branch`, `.staging_branch` | names | |
| `database.preview` | `branch-per-preview shared-nonprod none` | |
| `database.preview_data` | `schema-and-seed anonymised production-copy` | see environment-model's preview data policy |
| `database.protect_production` | bool | |
| `database.history_retention_days` | number | restore window (billed on some plans) |
| `database.preview_compute_min` | number | smallest compute for preview branches |
| `database.connect_development` | bool | should stay false |
| `cache.provider` **R** | `upstash redis none` | |
| `cache.provisioning` | `marketplace direct manual` | |
| `cache.region` | | |
| `cache.production` | `dedicated shared` | |
| `cache.nonprod` | `shared dedicated none` | |
| `cache.nonprod_resource` | name | the shared non-production instance |
| `cache.key_prefix` | template with `{env}` | previews add `{branch}` in code |
| `cache.preview_ttl_seconds` | number | |

## Environments

`environments.rule` is the data-isolation rule in one sentence.
`environments.<local|preview|staging|production>` describe where each gets
its database, cache, email and payments (free text keys the plan prints).
`environments.staging.branch` is the git branch staging tracks.
`environments.migrate_on_deploy` lists the deploy targets allowed to run
migrations; `preview` only with `database.preview: branch-per-preview`.

## Local services, secrets, registry, licence

| Field | Notes |
| --- | --- |
| `local_services.compose_file`, `.compose_project` | shared dev services; empty = project-bootstrap's compose template |
| `local_services.postgres` | `{host, port, user, password, container}`; loopback only; dev-only credentials |
| `local_services.redis.url`, `.upstash_rest`, `.mail`, `.s3` | |
| `local_services.scripts.ensure_db`, `.setup_env`, `.hooks_install` | the user's own scripts; empty = copies of project-bootstrap / quality-gates helpers |
| `secrets.source_of_truth` | `hosting 1password doppler infisical other` |
| `secrets.local_file`, `.pull_command` | the pull must target Development only |
| `secrets.guard` | `allow-list` (recommended) or `deny-list` |
| `secrets.prod_hosts_env` | variable a deny-list guard reads |
| `registry.file` **R**, `registry.markdown` | owned by project-registry |
| `license.default` **R**, `license.holder` | |

## Templates and setup log

`templates.source`: a folder, or `companions` to take the installed dxbh
skills' assets (project-bootstrap, quality-gates, secrets-hygiene, release-flow). `templates.sync_command`: the user's own sync tool, with `{repo}`.
`templates.files`: list of `{src, dest, mode}`; `managed` files stay
identical to the template, `starter` files are copied once.
`setup_log.dir` (default `.project`), `setup_log.commit`,
`setup_log.public_repos` (`commit` or `gitignore`).
