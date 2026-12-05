# skill-conventions-profile

One file with your project defaults, detected from your repos; the new-project skills read it.

Part of [dxbh-skills](https://github.com/dxbh0517/dxbh-skills). Browse all skills at
[skills.dxbh.dev](https://skills.dxbh.dev).

## What it does

Create, update or validate the conventions profile that the new-project skills read - one YAML file recording a developer's or team's choices - code folder and tiers, naming rules, default branch, git host and owner, visibility, topics, package manager and versions, task runner, hooks, CI template, hosting provider and team, plan features, database and cache providers and how they are provisioned, environments and the data-isolation rule, shared local services, where secrets live, the registry file, licence and templates. Detects most answers from the user's existing repos and logged-in CLIs, interviews for the rest, and never stores secrets.

Goal: one small file that answers every "which one do you use?" question, so new projects need only a name, a tier and a purpose.

## Install

```sh
# 1. skills CLI
npx skills add dxbh0517/skill-conventions-profile

# 2. hub installer
git clone https://github.com/dxbh0517/dxbh-skills && ./dxbh-skills/install.sh conventions-profile

# 3./4. manual: clone and symlink into your harness's skills folder
git clone https://github.com/dxbh0517/skill-conventions-profile
ln -s "$PWD/skill-conventions-profile/skills/conventions-profile" ~/.claude/skills/conventions-profile   # Claude Code
# or ~/.agents/skills/conventions-profile, ~/.cursor/skills/conventions-profile, ~/.codex/skills/conventions-profile
```

## Triggers

Use when the user says "write my conventions profile", "record my project defaults", "set up new-project for me", "my defaults changed, update the profile", "validate my profile", or when another new-project skill finds no profile.

Not for creating a project (new-project) or checking one (project-doctor).

Works alongside [new-project](https://skills.dxbh.dev/skills/new-project), [conventions-sync](https://skills.dxbh.dev/skills/conventions-sync), [infra-audit](https://skills.dxbh.dev/skills/infra-audit), [project-registry](https://skills.dxbh.dev/skills/project-registry) if installed; it does not need them.

## Requirements

- `node>=20`
- `bash`
- `git`
- Harnesses: Claude Code, Codex, Cursor, T3 Code.

## Privacy

`scripts/detect-profile.sh` reads your repos and asks logged-in CLIs for account names (`gh api user`, team slugs); it never reads tokens. The profile holds choices and names, never secrets.

## Development

```sh
python3 tools/check_skill.py
bash tests/run.sh
```

## License

MIT
