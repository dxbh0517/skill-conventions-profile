# Detecting a profile, and the interview

## Reading detect-profile.sh output

| Evidence | Profile field | Watch out for |
| --- | --- | --- |
| folders one level under the root | `paths.tiers.*.dir` | a flat folder (no tiers yet) is common; propose tiers, do not infer them |
| default branch counts | `git.default_branch` | old repos on `master`: new ones can still use `main`; do not rename old ones as part of this |
| git host and owner | `git.host`, `git.owner` | several owners (personal + org + clients): ask which owns new repos per tier |
| lockfile counts | `toolchain.package_manager` | repos with two lockfiles count twice; project-bootstrap fixes those |
| `mise.toml` / `justfile` / `Makefile` | `toolchain.task_runner` | a single repo using mise may be the new standard; ask |
| `lefthook.yml` / `.husky` / `.pre-commit-config.yaml` | `toolchain.hooks` | |
| workflow file names | `ci.template`, `ci.check_name` | many different workflows = no standard yet; quality-gates designs one |
| `.vercel`, `netlify.toml`, `wrangler.*`, `fly.toml`, `render.yaml` | `hosting.provider` | |
| env file hostname classes | `database.provider`, `cache.provider` | hosted hosts in local env files are a finding for secrets-hygiene, not a convention |
| `prisma/`, `drizzle.config.*`, `alembic.ini` | `stacks.orm` | |
| node pins | `toolchain.versions.node` | pin what the host runs, not the newest |
| LICENSE first lines | `license.*` | private products usually have none |

## Questions detection cannot answer

Ask these together, each with a suggested default:

1. **Tiers.** Which kinds of project do you have (products with users,
   client work, open source, internal tools, infra)? Folder per tier?
   Which tiers get a staging environment?
2. **Visibility and licence per tier.** Usually private + proprietary for
   products and clients, public + MIT for open source.
3. **Plans you pay for.** Git host plan (decides branch protection on
   private repos), hosting plan and which paid features to use (deployment
   checks, custom environments, rolling releases, analytics).
4. **Data provisioning.** Databases through the hosting marketplace (billing
   and env injection there; some settings dashboard-only) or directly with
   the provider (more API control)? Region?
5. **Cache layout.** One production instance per app plus one shared
   non-production instance with key prefixes (cheap), or one per environment?
6. **The isolation rule** in one sentence, e.g. "credentials never flow
   toward less-trusted environments; production data leaves production only
   after scrubbing". environment-model explains the model if the user has
   none yet.
7. **Local services.** Is there a shared compose file and helper scripts
   (database per worktree, env setup, hooks install)? Ports in use?
8. **Secrets.** Where is the source of truth (hosting env store, password
   manager, secrets manager)? Does the local env pull target Development
   only?
9. **Registry.** Where is the list of projects (file path)? project-registry
   creates one if there is none.
10. **Templates.** Is there a folder of files every repo shares (CI, hooks,
    task runner, guards, env validation)? If not, use `companions`.

## Writing the file

Start from the generic example in `assets/profile.example.yaml`, replace
values, delete nothing (unused sections get `none`/empty values so the
validator and the skills see an explicit choice). Add comments for anything
non-obvious (why a port is non-default, where an id was read from).
