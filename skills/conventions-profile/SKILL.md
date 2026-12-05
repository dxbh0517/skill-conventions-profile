---
name: conventions-profile
description: Create, update or validate the conventions profile that the new-project skills read - one YAML file recording a developer's or team's choices - code folder and tiers, naming rules, default branch, git host and owner, visibility, topics, package manager and versions, task runner, hooks, CI template, hosting provider and team, plan features, database and cache providers and how they are provisioned, environments and the data-isolation rule, shared local services, where secrets live, the registry file, licence and templates. Detects most answers from the user's existing repos and logged-in CLIs, interviews for the rest, and never stores secrets. Use when the user says "write my conventions profile", "record my project defaults", "set up new-project for me", "my defaults changed, update the profile", "validate my profile", or when another new-project skill finds no profile. Not for creating a project (new-project) or checking one (project-doctor).
---

# Conventions profile

Goal: one small file that answers every "which one do you use?" question,
so new projects need only a name, a tier and a purpose.

Location (first found wins): an explicit path, `$NEW_PROJECT_PROFILE`, then
`~/.config/new-project/profile.yaml`. Teams can keep it in a shared repo and
point the variable at it. The full field list with defaults and allowed
values: [references/schema.md](references/schema.md). A complete generic
example: [assets/profile.example.yaml](assets/profile.example.yaml).

## Workflow

### 1. Look for an existing profile

```bash
node <this skill>/scripts/validate-profile.mjs        # exit 2 = none found
```

If one exists and the user wants a change, edit only the fields they name,
re-validate, and show the diff.

### 2. Detect (read-only)

```bash
bash <this skill>/scripts/detect-profile.sh --code-root <dir> [--cli]
```

It counts, across the user's existing checkouts: folder layout, default
branch, git host and owner, package managers, task runners, hook tools, CI
workflows, hosting configs, database/cache providers (by hostname pattern in
env files, never values), ORMs, Node pins and licences, and prints a YAML
draft. `--cli` adds the git login and hosting team slugs from logged-in
CLIs (read-only calls). How to read the evidence, and which answers detection
cannot give: [references/detect-and-interview.md](references/detect-and-interview.md).

If the **infra-audit** or **project-registry** skill has already
produced a report or registry, read it too: it has the hosting and data
inventory and the tiers.

### 3. Interview for the gaps

Ask in one message, grouped, each with the detected value as the default.
The questions that detection never answers are listed in the reference:
tiers and which get staging, visibility per tier, licence per tier, plan
features the user pays for, the provisioning route for databases
(marketplace vs direct), the cache layout (dedicated production, shared
non-production), and the data-isolation rule in one sentence.

Majority is not intent: if most old repos use `master` or capitalised
folder names, ask whether new projects should follow that or the new rule.

### 4. Write and validate

Write the YAML at the location the user picks (suggest
`~/.config/new-project/profile.yaml`, or a shared infra repo plus the
`NEW_PROJECT_PROFILE` variable). Then:

```bash
node <this skill>/scripts/validate-profile.mjs <file>
```

It checks required fields, allowed values, tier definitions, naming regex,
plan/feature combinations (for example rulesets on free private GitHub repos,
custom environments on a free hosting plan), marketplace availability per
host, that a shared non-production cache has `{env}` in its key prefix, that
previews only migrate when they have their own database, that local services
bind to loopback, that templates exist, and that nothing looks like a secret
(reported by key, never by value). Fix errors; explain each warning to the
user and either fix it or note it as accepted.

### 5. Verify ids, not guesses

Account and team values must come from the providers, not memory:
`gh api user --jq .login`, `glab api user | jq -r .username`,
`vercel teams ls --format json | jq -r '.teams[].slug'`,
`netlify api listAccountsForUser | jq -r '.[].slug'`, `flyctl orgs list`.
Prefer slugs to internal ids; when an id is unavoidable, record where it was
read from in a comment.

## Rules

- Names, slugs, regions and choices only. No tokens, passwords, API keys or
  connection strings to anything but loopback dev services.
- Keep one profile per person or team; per-project exceptions belong in the
  project's `.project/project.yaml`, not in new profile fields.
- When the profile changes in a way that affects existing projects
  (templates, CI, versions), hand off to **conventions-sync** to roll it out.
