#!/usr/bin/env node
// validate-profile.mjs: check a new-project conventions profile.
//
// Usage: node validate-profile.mjs [profile.yaml] [--json] [--no-fs]
//   With no path: $NEW_PROJECT_PROFILE, then ~/.config/new-project/profile.yaml.
//   --no-fs   skip checks that look at the local disk (paths, template files)
//   --json    machine-readable result
// Exit: 0 valid (warnings allowed), 1 errors, 2 usage / file not found.
// Never prints secret values: a suspected secret is reported by its key path only.
import fs from "node:fs";
import path from "node:path";
import { findProfile, loadProfile, expandHome, get } from "./profile-lib.mjs";

const args = process.argv.slice(2);
if (args.includes("-h") || args.includes("--help")) {
  console.log(fs.readFileSync(new URL(import.meta.url)).toString().split("\n").slice(1, 9).map((l) => l.replace(/^\/\/ ?/, "")).join("\n"));
  process.exit(0);
}
const json = args.includes("--json");
const noFs = args.includes("--no-fs");
const file = args.find((a) => !a.startsWith("--"));
const found = findProfile(file);
if (!found) {
  console.error(file ? `validate-profile: ${file} not found` : "validate-profile: no profile found (pass a path, set NEW_PROJECT_PROFILE, or create ~/.config/new-project/profile.yaml)");
  process.exit(2);
}

const errors = [];
const warnings = [];
const err = (k, m) => errors.push(`${k}: ${m}`);
const warn = (k, m) => warnings.push(`${k}: ${m}`);

let p;
try {
  p = loadProfile(found.path);
} catch (e) {
  err("yaml", e.message);
  finish();
}

const ENUMS = {
  "git.host": ["github", "gitlab"],
  "git.owner_type": ["user", "org"],
  "git.dependency_updates": ["renovate", "dependabot", "none"],
  "git.branch_protection": ["auto", "rulesets", "none"],
  "git.merge.squash_title": ["pr_title", "commit_or_pr_title"],
  "git.commit_convention": ["conventional", "none"],
  "toolchain.language": ["node", "python", "go", "rust", "other"],
  "toolchain.package_manager": ["pnpm", "npm", "bun", "yarn", "uv", "poetry", "cargo", "go"],
  "toolchain.task_runner": ["mise", "just", "make", "scripts"],
  "toolchain.hooks": ["lefthook", "husky", "pre-commit", "none"],
  "toolchain.secret_scanner": ["gitleaks", "trufflehog", "none"],
  "stacks.orm": ["prisma", "drizzle", "sqlalchemy", "none"],
  "ci.provider": ["github-actions", "gitlab-ci", "none"],
  "hosting.provider": ["vercel", "netlify", "cloudflare", "fly", "render", "none"],
  "hosting.preview_protection": ["standard", "all", "none"],
  "database.provider": ["neon", "supabase", "planetscale", "postgres", "sqlite", "none"],
  "database.provisioning": ["marketplace", "direct", "manual"],
  "database.preview": ["branch-per-preview", "shared-nonprod", "none"],
  "database.preview_data": ["schema-and-seed", "anonymised", "production-copy"],
  "cache.provider": ["upstash", "redis", "none"],
  "cache.provisioning": ["marketplace", "direct", "manual"],
  "cache.production": ["dedicated", "shared"],
  "cache.nonprod": ["shared", "dedicated", "none"],
  "secrets.source_of_truth": ["hosting", "1password", "doppler", "infisical", "other"],
  "secrets.guard": ["allow-list", "deny-list"],
  "setup_log.public_repos": ["commit", "gitignore"],
};
const REQUIRED = [
  "version", "paths.code_root", "paths.default_tier", "paths.tiers", "naming.pattern",
  "git.host", "git.owner", "git.plan", "git.default_branch",
  "toolchain.package_manager", "toolchain.task_runner", "toolchain.hooks",
  "hosting.provider", "database.provider", "cache.provider", "registry.file", "license.default",
];
const ENVS = ["local", "preview", "staging", "production"];
const PLANS = {
  github: ["free", "pro", "team", "enterprise"],
  gitlab: ["free", "premium", "ultimate"],
  vercel: ["hobby", "pro", "enterprise"],
  netlify: ["free", "starter", "pro", "business", "enterprise"],
  cloudflare: ["free", "paid"],
  fly: ["payg", "launch", "scale", "enterprise"],
  render: ["hobby", "professional", "organization", "enterprise"],
};

if (p.version !== 1) err("version", `must be 1 (got ${JSON.stringify(p.version)})`);
for (const k of REQUIRED) if (get(p, k) === undefined || get(p, k) === "") err(k, "required");
for (const [k, allowed] of Object.entries(ENUMS)) {
  const v = get(p, k);
  if (v !== undefined && v !== null && v !== "" && !allowed.includes(v)) err(k, `must be one of ${allowed.join(", ")} (got ${JSON.stringify(v)})`);
}

// Tiers
const tiers = get(p, "paths.tiers", {});
if (tiers && typeof tiers === "object" && !Array.isArray(tiers)) {
  if (!Object.keys(tiers).length) err("paths.tiers", "define at least one tier");
  if (p.paths?.default_tier && !tiers[p.paths.default_tier]) err("paths.default_tier", `"${p.paths.default_tier}" is not a tier`);
  for (const [t, def] of Object.entries(tiers)) {
    const k = `paths.tiers.${t}`;
    if (!def || typeof def !== "object") { err(k, "must be a map"); continue; }
    if (!def.dir) err(`${k}.dir`, "required");
    else if (/\s/.test(def.dir) || def.dir.startsWith("/")) err(`${k}.dir`, "relative to code_root, no spaces");
    if (def.visibility && !["private", "public", "internal"].includes(def.visibility)) err(`${k}.visibility`, "private | public | internal");
    for (const e of def.environments ?? []) if (!ENVS.includes(e)) err(`${k}.environments`, `unknown environment ${e}`);
    if (def.environments && !def.environments.includes("local")) warn(`${k}.environments`, "every tier should include local");
    if (def.topics && !Array.isArray(def.topics)) err(`${k}.topics`, "must be a list");
    if (/\{client\}/.test(def.dir ?? "") && !(def.topics ?? []).some((x) => String(x).includes("{client}"))) warn(`${k}.topics`, "dir uses {client}; consider a client-{client} topic");
  }
} else err("paths.tiers", "must be a map of tier name -> settings");

// Naming
try {
  const re = new RegExp(get(p, "naming.pattern", ".*"));
  for (const ex of ["acme-notes", "x"]) if (ex === "acme-notes" && !re.test(ex)) warn("naming.pattern", `rejects a typical name like ${ex}`);
} catch (e) { err("naming.pattern", `invalid regular expression: ${e.message}`); }
for (const k of ["folder", "repo", "hosting_project", "database", "cache"]) {
  const v = get(p, `naming.${k}`);
  if (v !== undefined && !String(v).includes("{name}")) warn(`naming.${k}`, "does not contain {name}; every project would get the same name");
}

// Git
const host = get(p, "git.host");
if (host && PLANS[host] && !PLANS[host].includes(get(p, "git.plan"))) err("git.plan", `for ${host} use one of ${PLANS[host].join(", ")}`);
if (host === "github" && get(p, "git.plan") === "free" && get(p, "git.branch_protection") === "rulesets") {
  const priv = Object.entries(tiers ?? {}).filter(([, d]) => d?.visibility !== "public").map(([t]) => t);
  if (priv.length) warn("git.branch_protection", `rulesets on private repos need a paid GitHub plan; tiers ${priv.join(", ")} are private. Use "auto" so protection is applied only where it works.`);
}
if (get(p, "git.default_branch") && !/^[A-Za-z0-9._\/-]+$/.test(get(p, "git.default_branch"))) err("git.default_branch", "not a valid branch name");
if (host === "gitlab" && get(p, "ci.provider") === "github-actions") err("ci.provider", "github-actions with a gitlab host");
if (host === "github" && get(p, "ci.provider") === "gitlab-ci") err("ci.provider", "gitlab-ci with a github host");

// Toolchain consistency
const lang = get(p, "toolchain.language");
const pm = get(p, "toolchain.package_manager");
const pmLang = { pnpm: "node", npm: "node", bun: "node", yarn: "node", uv: "python", poetry: "python", cargo: "rust", go: "go" };
if (lang && pm && lang !== "other" && pmLang[pm] !== lang) err("toolchain.package_manager", `${pm} does not fit language ${lang}`);
if (lang === "node" && !get(p, "toolchain.versions.node")) warn("toolchain.versions.node", "pin the Node major the host runs");
if (get(p, "toolchain.versions.node") !== undefined && typeof get(p, "toolchain.versions.node") !== "string") warn("toolchain.versions.node", "quote version numbers (\"24\") so they stay strings");
if (get(p, "toolchain.hooks") === "pre-commit" && lang === "node") warn("toolchain.hooks", "pre-commit framework in a node stack; lefthook or husky is more usual");

// Hosting
const hp = get(p, "hosting.provider");
const hplan = get(p, "hosting.plan");
if (hp && hp !== "none") {
  if (!get(p, "hosting.scope")) err("hosting.scope", "required: the team/account slug projects are created in");
  if (PLANS[hp] && hplan && !PLANS[hp].includes(hplan)) err("hosting.plan", `for ${hp} use one of ${PLANS[hp].join(", ")}`);
  const scope = String(get(p, "hosting.scope", ""));
  if (/^team_[A-Za-z0-9]{8,}$/.test(scope)) warn("hosting.scope", "looks like an internal id; prefer the slug shown by the provider CLI (ids are fine only if you verified them)");
  const paid = { vercel: ["pro", "enterprise"] };
  if (paid[hp]) {
    for (const f of ["deployment_checks", "custom_environments", "rolling_releases", "observability_plus"]) {
      if (get(p, `hosting.features.${f}`) === true && !paid[hp].includes(hplan)) warn(`hosting.features.${f}`, `usually needs a paid ${hp} plan (profile says ${hplan})`);
    }
  }
}
const stagingTiers = Object.entries(tiers ?? {}).filter(([, d]) => (d?.environments ?? []).includes("staging")).map(([t]) => t);
if (stagingTiers.length && hp === "vercel" && get(p, "hosting.features.custom_environments") !== true) {
  warn("hosting.features.custom_environments", `tiers ${stagingTiers.join(", ")} want staging but custom environments are off; the plan will use a branch-scoped preview alias instead`);
}

// Data
const dp = get(p, "database.provider");
if (get(p, "database.provisioning") === "marketplace") {
  const ok = { vercel: ["neon", "supabase", "planetscale"], netlify: ["neon", "supabase"] };
  if (!(ok[hp] ?? []).includes(dp)) err("database.provisioning", `marketplace provisioning of ${dp} is not available on ${hp}; use direct or manual`);
}
if (get(p, "cache.provisioning") === "marketplace" && !["vercel"].includes(hp)) err("cache.provisioning", `marketplace cache on ${hp} is not supported by these skills; use direct`);
if (dp === "sqlite" && get(p, "database.preview") === "branch-per-preview") warn("database.preview", "sqlite has no branching; previews get their own file/database instead");
if (get(p, "database.connect_development") === true) warn("database.connect_development", "true hands local machines a hosted database URL; the environment model expects local services");
if (get(p, "database.preview_data") === "production-copy") warn("database.preview_data", "production copies in previews carry personal data; prefer schema-and-seed or anonymised");
if (get(p, "cache.provider") !== "none" && get(p, "cache.nonprod") === "shared" && !String(get(p, "cache.key_prefix", "")).includes("{env}")) {
  err("cache.key_prefix", "a shared non-production cache needs {env} (and previews add {branch}) in the key prefix, or environments collide");
}
for (const e of get(p, "environments.migrate_on_deploy", [])) {
  if (!ENVS.includes(e)) err("environments.migrate_on_deploy", `unknown environment ${e}`);
  if (e === "preview" && get(p, "database.preview") !== "branch-per-preview") err("environments.migrate_on_deploy", "previews may migrate only when each preview has its own database branch");
  if (e === "local") err("environments.migrate_on_deploy", "local is not a deploy target");
}
if (!get(p, "environments.rule")) warn("environments.rule", "state the data-isolation rule in one sentence");

// Local services
const lsPort = get(p, "local_services.postgres.port");
if (lsPort !== undefined && (typeof lsPort !== "number" || lsPort < 1 || lsPort > 65535)) err("local_services.postgres.port", "must be a port number");
const lsHost = String(get(p, "local_services.postgres.host", "127.0.0.1"));
if (!/^(127\.0\.0\.1|localhost|::1|\[::1\])$/.test(lsHost)) err("local_services.postgres.host", "local services must bind to a loopback address");

// Licence
const lic = [get(p, "license.default"), ...Object.values(tiers ?? {}).map((d) => d?.license)].filter(Boolean);
const LIC = ["MIT", "Apache-2.0", "BSD-3-Clause", "ISC", "MPL-2.0", "GPL-3.0", "AGPL-3.0", "LGPL-3.0", "Unlicense", "proprietary", "none"];
for (const l of lic) if (!LIC.includes(l)) warn("license", `${l} is not one of ${LIC.join(", ")}; the skills will ask before writing a LICENSE`);
if (lic.includes("MIT") && !get(p, "license.holder") && !get(p, "owner.display_name")) warn("license.holder", "needed for the copyright line");

// Templates and paths on disk
const tsrc = get(p, "templates.source");
const tfiles = get(p, "templates.files", []);
if (!Array.isArray(tfiles)) err("templates.files", "must be a list");
else for (const [i, f] of tfiles.entries()) {
  if (!f?.src || !f?.dest) err(`templates.files[${i}]`, "needs src and dest");
  if (f?.mode && !["managed", "starter"].includes(f.mode)) err(`templates.files[${i}].mode`, "managed | starter");
  if (f?.dest && (f.dest.startsWith("/") || f.dest.includes(".."))) err(`templates.files[${i}].dest`, "must be a path inside the repo");
}
if (!noFs) {
  const root = expandHome(get(p, "paths.code_root", ""));
  if (root && !fs.existsSync(root)) warn("paths.code_root", `${get(p, "paths.code_root")} does not exist yet`);
  if (root && /\s/.test(root)) err("paths.code_root", "no spaces: they break scripts and database names");
  if (tsrc && tsrc !== "companions") {
    const dir = expandHome(tsrc);
    if (!fs.existsSync(dir)) warn("templates.source", `${tsrc} not found`);
    else if (Array.isArray(tfiles)) for (const f of tfiles) if (f?.src && !fs.existsSync(path.join(dir, f.src))) warn("templates.files", `${f.src} missing in ${tsrc}`);
  }
  for (const k of ["compose_file", "scripts.ensure_db", "scripts.setup_env", "scripts.hooks_install"]) {
    const v = get(p, `local_services.${k}`);
    if (v && !fs.existsSync(expandHome(v))) warn(`local_services.${k}`, `${v} not found`);
  }
  const reg = get(p, "registry.file");
  if (reg && !fs.existsSync(expandHome(reg))) warn("registry.file", `${reg} does not exist yet; project-registry creates it on the first entry`);
}

// No secrets in profiles. Local-service defaults (dev/devdevdev and empty) are fine.
const LOCAL_OK = new Set(["", "dev", "devdevdev", "postgres", "password"]);
(function walk(o, pre) {
  if (o && typeof o === "object") {
    for (const [k, v] of Object.entries(o)) walk(v, pre ? `${pre}.${k}` : k);
    return;
  }
  if (typeof o !== "string") return;
  const key = pre.split(".").pop().replace(/\[\d+\]$/, "");
  const inLocal = pre.startsWith("local_services.");
  if (/(token|secret|password|api_?key|private_?key)$/i.test(key) && !LOCAL_OK.has(o) && !(inLocal && o.length < 16)) err(pre, "looks like a secret; profiles hold names only (value not shown)");
  const m = o.match(/^[a-z+]+:\/\/[^/\s:@]+:([^@\s]+)@([^/:?\s]+)/i);
  if (m && !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(m[2])) err(pre, "connection string with a password for a non-local host (value not shown)");
  if (/\b(ghp|gho|github_pat|glpat|sk_live|rk_live|xox[abp])_[A-Za-z0-9_]{10,}/.test(o)) err(pre, "contains a token (value not shown)");
})(p, "");

finish();

function finish() {
  const ok = errors.length === 0;
  if (json) console.log(JSON.stringify({ file: found.path, source: found.source, ok, errors, warnings }, null, 2));
  else {
    console.log(`profile: ${found.path} (${found.source})`);
    for (const e of errors) console.log(`ERROR  ${e}`);
    for (const w of warnings) console.log(`WARN   ${w}`);
    console.log(ok ? `valid (${warnings.length} warning(s))` : `${errors.length} error(s), ${warnings.length} warning(s)`);
  }
  process.exit(ok ? 0 : 1);
}
