#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { ensureStore, addMemory, queryMemory, readAllMemories, removeMemory } from '../src/core/memory.mjs';
import { createTaskWorktree, cleanupTaskWorktree } from '../src/core/worktree.mjs';
import { startMcpStdioServer, VALID_LANGS, resolveDisplayLang } from '../src/core/mcp.mjs';
import { detectTechStack, renderAdaptiveBlueprint } from '../src/core/blueprint.mjs';
import { checkProjectDocs } from '../src/core/checker.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = fileURLToPath(import.meta.url);
const SRC_DIR = path.resolve(__dirname, '../src');
const VALID_MODES = ['standard', 'autopilot'];

const MODE_BLOCKS = {
  standard: `## Execution Mode: Standard
- Confirm major architecture or schema changes concisely before implementation; execute approved tasks autonomously.`,
  autopilot: `## Execution Mode: Autopilot
- Execute queued tasks end-to-end autonomously; pause only for destructive actions, external production deploys, or ambiguous business trade-offs.`
};

function buildClaudeCommands(cliPath) {
  const execCmd = `if command -v ai-kit >/dev/null 2>&1; then ai-kit; else node "${cliPath}"; fi`;
  return {
    'ai-kit-init.md': `Initialize AI-Kit engineering harness in the current project directory.

Optional mode argument: \`$ARGUMENTS\` (\`standard\` or \`autopilot\`, defaults to \`standard\`).

Steps:
1. Run in the current workspace root:
   \`\`\`bash
   MODE="\${ARGUMENTS:-standard}"
   if command -v ai-kit >/dev/null 2>&1; then
     ai-kit init . "$MODE"
   else
     node "${cliPath}" init . "$MODE"
   fi
   \`\`\`
2. Summarize the generated files (\`AGENTS.md\`, \`CLAUDE.md\`, \`docs/blueprints/fullstack-core.md\`, \`docs/plans/queue.md\`) in the user's language and ask what feature or task they want to start with.
`,
    'ai-kit-redblue.md': `Run a Red-Blue adversarial verification on the target module, endpoint, or feature: \`$ARGUMENTS\`.

Follow the Red-Blue protocol in \`AGENTS.md\` and \`docs/blueprints/fullstack-core.md\`:
1. **Red Team**: Write executable edge-case and exploit tests (IDOR/privilege escalation, malformed payloads, duplicate concurrent submissions, illegal state transitions) without weakening or altering production logic first.
2. **Blue Team**: Fix all verified vulnerabilities cleanly and keep every exploit test as a permanent regression guard.
3. Run the full relevant test suite and report findings and fixes concisely in the user's language.
`,
    'ai-kit-wt.md': `Create an isolated git worktree and scoped task card for parallel development.

Task name: \`$ARGUMENTS\` (if empty, ask the user for a short kebab-case task name first).

Steps:
1. Run in the repository root:
   \`\`\`bash
   if command -v ai-kit >/dev/null 2>&1; then
     ai-kit wt add "$ARGUMENTS"
   else
     node "${cliPath}" wt add "$ARGUMENTS"
   fi
   \`\`\`
2. Read the JSON output (\`worktreeDir\`, \`branch\`, \`cardPath\`) and provide a ready-to-paste starter prompt for opening a new coding-agent window in \`worktreeDir\`.
`,
    'ai-kit-mem.md': `Manage personal private memory in \`~/.ai-kit/memory/\` based on the user's request: \`$ARGUMENTS\`.

Use \`node ~/.ai-kit/bin/memory.mjs\` (or \`${execCmd}\`):
- Query: \`node ~/.ai-kit/bin/memory.mjs query "<keywords>"\`
- List: \`node ~/.ai-kit/bin/memory.mjs list\`
- Add (ONLY after verified tests, Red-Blue confirmation, or explicit user approval): \`node ~/.ai-kit/bin/memory.mjs add <pitfall|domain|style> <topic> "<tags>" "<concise rule>" --verified\`
- Remove: \`node ~/.ai-kit/bin/memory.mjs remove <topic>\`

Respond concisely in the user's language.
`
  };
}

export function getHomeKitDir(homeDir = os.homedir()) {
  return process.env.AI_KIT_HOME_DIR || path.join(homeDir, '.ai-kit');
}

export function getClaudeCommandsDir(homeDir = os.homedir()) {
  return process.env.AI_KIT_CLAUDE_COMMANDS_DIR || path.join(homeDir, '.claude', 'commands');
}

export function installClaudeCommands(options = {}) {
  const claudeCommandsDir = options.claudeCommandsDir || getClaudeCommandsDir(options.homeDir);
  const commands = buildClaudeCommands(options.cliPath || CLI_PATH);
  fs.mkdirSync(claudeCommandsDir, { recursive: true });
  const installedFiles = [];
  for (const [filename, content] of Object.entries(commands)) {
    const filePath = path.join(claudeCommandsDir, filename);
    fs.writeFileSync(filePath, content, 'utf8');
    installedFiles.push(filename);
  }
  return { claudeCommandsDir, commands: installedFiles };
}

function upsertJsonMcpServer(filePath, entry) {
  let data = {};
  if (fs.existsSync(filePath)) {
    data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  }
  if (!data.mcpServers || typeof data.mcpServers !== 'object') {
    data.mcpServers = {};
  }
  data.mcpServers['ai-kit'] = entry;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function upsertCodexTomlMcp(filePath, cliPath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const escapedPath = cliPath.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const block = `[mcp_servers.ai-kit]\ncommand = "node"\nargs = ["${escapedPath}", "mcp"]\n`;
  const sectionRe = /^\[mcp_servers\.(?:"ai-kit"|ai-kit)\][\s\S]*?(?=^\[|\s*$)/m;
  const next = sectionRe.test(content)
    ? content.replace(sectionRe, block.trimEnd())
    : `${content.trimEnd()}\n\n${block}`;
  fs.writeFileSync(filePath, next.endsWith('\n') ? next : `${next}\n`, 'utf8');
}

/**
 * Register ai-kit as an MCP server across detected local AI clients.
 */
export function registerMcpClients(options = {}) {
  const homeDir = options.homeDir || os.homedir();
  const cliPath = options.cliPath || CLI_PATH;
  const registered = [];

  const claudeJson = options.claudeJsonPath || path.join(homeDir, '.claude.json');
  if (fs.existsSync(claudeJson)) {
    upsertJsonMcpServer(claudeJson, { type: 'stdio', command: 'node', args: [cliPath, 'mcp'] });
    registered.push({ client: 'claude-code', configPath: claudeJson });
  }

  const antigravityDir = path.join(homeDir, '.gemini', 'antigravity');
  const antigravityMcp = options.antigravityMcpPath || path.join(antigravityDir, 'mcp_config.json');
  if (options.antigravityMcpPath ? fs.existsSync(path.dirname(antigravityMcp)) : fs.existsSync(antigravityDir)) {
    upsertJsonMcpServer(antigravityMcp, { command: 'node', args: [cliPath, 'mcp'] });
    registered.push({ client: 'antigravity', configPath: antigravityMcp });
  }

  const codexToml = options.codexTomlPath || path.join(homeDir, '.codex', 'config.toml');
  if (fs.existsSync(codexToml)) {
    upsertCodexTomlMcp(codexToml, cliPath);
    registered.push({ client: 'codex', configPath: codexToml });
  }

  return registered;
}

export function installGlobal(mode = 'standard', options = {}) {
  const safeMode = VALID_MODES.includes(mode) ? mode : 'standard';
  const homeKit = getHomeKitDir(options.homeDir);
  const memDir = options.memoryDir || path.join(homeKit, 'memory');

  ensureStore(memDir);
  fs.mkdirSync(path.join(homeKit, 'bin'), { recursive: true });
  fs.mkdirSync(path.join(homeKit, 'blueprints'), { recursive: true });

  fs.copyFileSync(path.join(SRC_DIR, 'core/memory.mjs'), path.join(homeKit, 'bin/memory.mjs'));
  fs.chmodSync(path.join(homeKit, 'bin/memory.mjs'), 0o755);

  fs.copyFileSync(
    path.join(SRC_DIR, 'blueprints/fullstack-core.md'),
    path.join(homeKit, 'blueprints/fullstack-core.md')
  );

  const lang = VALID_LANGS.includes(options.lang) ? options.lang : resolveDisplayLang({ homeKitDir: homeKit });
  const baseRule = fs.readFileSync(path.join(SRC_DIR, 'rules/global.md'), 'utf8').trim();
  const compiled = `${baseRule}\n\n${MODE_BLOCKS[safeMode]}\n`;
  fs.writeFileSync(path.join(homeKit, 'AGENTS.md'), compiled, 'utf8');
  fs.writeFileSync(
    path.join(homeKit, 'config.json'),
    JSON.stringify({ mode: safeMode, lang, updatedAt: new Date().toISOString() }, null, 2) + '\n',
    'utf8'
  );

  try {
    addMemory(
      'pitfall',
      'cleanup-headless-browser',
      ['e2e', 'playwright', 'browser', 'cleanup'],
      'Close headless browsers in finally blocks and clean up stray chrome-headless-shell processes after end-to-end verification.',
      true,
      memDir
    );
  } catch {
    // Already seeded
  }

  const claudeResult = installClaudeCommands({
    homeDir: options.homeDir,
    claudeCommandsDir: options.claudeCommandsDir,
    cliPath: options.cliPath
  });

  const mcpClients = options.skipMcpRegister
    ? []
    : registerMcpClients({
        homeDir: options.homeDir,
        cliPath: options.cliPath,
        claudeJsonPath: options.claudeJsonPath,
        antigravityMcpPath: options.antigravityMcpPath,
        codexTomlPath: options.codexTomlPath
      });

  return {
    homeKit,
    mode: safeMode,
    lang,
    claudeCommandsDir: claudeResult.claudeCommandsDir,
    commands: claudeResult.commands,
    mcpClients
  };
}

export function setDisplayLang(lang, options = {}) {
  if (!VALID_LANGS.includes(lang)) {
    throw new Error(`Invalid language "${lang}". Valid options: ${VALID_LANGS.join(', ')}`);
  }
  const homeKit = getHomeKitDir(options.homeDir);
  fs.mkdirSync(homeKit, { recursive: true });
  const configPath = path.join(homeKit, 'config.json');
  let config = { mode: 'standard' };
  if (fs.existsSync(configPath)) {
    try {
      config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    } catch {
      // Reset malformed config
    }
  }
  config.lang = lang;
  config.updatedAt = new Date().toISOString();
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', 'utf8');
  return { configPath, lang };
}

function parseFlagAndPositionals(args, flagName) {
  const positionals = [];
  let flagValue;
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === `--${flagName}` && i + 1 < args.length) {
      flagValue = args[i + 1];
      i += 1;
    } else if (arg.startsWith(`--${flagName}=`)) {
      flagValue = arg.slice(flagName.length + 3);
    } else {
      positionals.push(arg);
    }
  }
  return { flagValue, positionals };
}

function detectSubRepos(rootDir) {
  if (fs.existsSync(path.join(rootDir, '.git'))) {
    return [];
  }
  const entries = fs.readdirSync(rootDir, { withFileTypes: true });
  return entries
    .filter(e => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules')
    .map(e => path.join(rootDir, e.name))
    .filter(dir => fs.existsSync(path.join(dir, '.git')));
}

function appendGitExclude(repoDir, patterns) {
  const excludePath = path.join(repoDir, '.git', 'info', 'exclude');
  if (!fs.existsSync(path.dirname(excludePath))) return false;
  const existing = fs.existsSync(excludePath) ? fs.readFileSync(excludePath, 'utf8') : '';
  const lines = new Set(existing.split('\n').map(l => l.trim()).filter(Boolean));
  const toAdd = patterns.filter(p => !lines.has(p));
  if (toAdd.length > 0) {
    const prefix = existing && !existing.endsWith('\n') ? '\n' : '';
    fs.appendFileSync(excludePath, `${prefix}${toAdd.join('\n')}\n`, 'utf8');
  }
  return true;
}

const STACK_MARKERS = [
  ['package.json', 'Node.js / TypeScript / Frontend'],
  ['pom.xml', 'Java (Maven)'],
  ['build.gradle', 'Java / Kotlin (Gradle)'],
  ['go.mod', 'Go'],
  ['pyproject.toml', 'Python'],
  ['requirements.txt', 'Python'],
  ['Cargo.toml', 'Rust']
];

function detectProjectSignals(dir) {
  const stacks = [];
  for (const [file, label] of STACK_MARKERS) {
    if (fs.existsSync(path.join(dir, file))) {
      stacks.push(`${label} (\`${file}\`)`);
    }
  }
  const topDirs = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter(e => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules' && e.name !== 'docs')
    .map(e => e.name);
  return { stacks, topDirs };
}

const PROTOCOL_START = '<!-- ai-kit:protocol:start -->';
const PROTOCOL_END = '<!-- ai-kit:protocol:end -->';
const BLUEPRINT_START = '<!-- ai-kit:blueprint:start -->';
const BLUEPRINT_END = '<!-- ai-kit:blueprint:end -->';
const VALID_SUB_REPO_STRATEGIES = ['root-only', 'pointer-excluded', 'full-sync'];

function mergeFileWithMarkers(filePath, body, startMarker, endMarker, defaultFooter) {
  const block = `${startMarker}\n${body.trim()}\n${endMarker}`;
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, `${block}\n\n${defaultFooter}\n`, 'utf8');
    return;
  }

  const existing = fs.readFileSync(filePath, 'utf8');
  const startIdx = existing.indexOf(startMarker);
  const endIdx = existing.indexOf(endMarker);

  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    const before = existing.slice(0, startIdx);
    const after = existing.slice(endIdx + endMarker.length);
    fs.writeFileSync(filePath, `${before}${block}${after}`, 'utf8');
    return;
  }

  fs.writeFileSync(filePath, `${block}\n\n${existing}`, 'utf8');
}

function discoverLegacyDocs(rootDir, subRepoDirs = []) {
  const found = new Set();
  const scanDirs = [rootDir, ...subRepoDirs];

  for (const base of scanDirs) {
    for (const single of ['.cursorrules', 'CLAUDE.md', 'AGENTS.md', '.github/copilot-instructions.md']) {
      const full = path.join(base, single);
      if (fs.existsSync(full)) {
        found.add(path.relative(rootDir, full));
      }
    }
    for (const folder of ['rules', 'aiDoc']) {
      const dir = path.join(base, folder);
      if (!fs.existsSync(dir)) continue;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isFile() && entry.name.endsWith('.md')) {
          found.add(path.relative(rootDir, path.join(dir, entry.name)));
        }
      }
    }
  }

  return Array.from(found).sort();
}

function buildInitialProjectMap(targetDir, subRepos, detectedStacks) {
  const { stacks, topDirs } = detectProjectSignals(targetDir);
  const combinedStacks = detectedStacks.length > 0 ? detectedStacks.join(', ') : stacks.join(', ') || '_To be analyzed by AI from codebase_';
  const dirText = topDirs.length > 0 ? topDirs.map(d => `- \`${d}/\``).join('\n') : '- _Empty workspace_';
  const polyText = subRepos.length > 0 ? `\n## Sub-Repositories\n${subRepos.map(r => `- \`${r}\``).join('\n')}\n` : '';

  return `# Project Context & Boundary Map

> **TL;DR Summary**: \`${path.basename(targetDir)}\` (${combinedStacks}). Living high-signal map (keep <= 180 lines; auto-updated as project advances).

## Quick Lookup Index (Locate Before Reading)
| Problem / Area | Primary Entry File(s) | Notes |
| :--- | :--- | :--- |
| Routes / API Endpoints | \`<path>\` | Entrypoints & request validation |
| Auth / Tenant / IDOR | \`<path>\` | Server-side session & role checks |
| DB Schema / Migrations | \`<path>\` | Forward + rollback SQL required |
| Global Error Handling | \`<path>\` | Unified error codes & safe responses |
| Core Business / Tests | \`<path>\` | Key domain logic & test suite |

## 1. Key Commands
- Build: \`<command>\`
- Test: \`<command>\`
- Lint / Typecheck: \`<command>\`

## 2. Directory & Module Responsibilities
${dirText}
${polyText}
## 3. Core Architecture & Data Flows
- _Document primary request/data flows and shared API contracts here._

## 4. Boundaries & Database Rollback Guardrails
- **Allowed**: Keep changes scoped to the target module; locate symbols before reading (<=150 lines/chunk).
- **Database Protection**: Never modify applied migrations; every schema/bulk data change must include an executable **rollback/restore script** (or verified backup). Never run irreversible \`DROP\`/\`TRUNCATE\`/un-scoped \`DELETE\` without explicit approval.
- **Forbidden**: Do not bypass server-side auth/IDOR checks or weaken tests to pass.
`;
}

function writeRootHarness(dir, protocolContent, blueprintContent) {
  fs.mkdirSync(path.join(dir, 'docs/plans'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'docs/blueprints'), { recursive: true });
  mergeFileWithMarkers(
    path.join(dir, 'AGENTS.md'),
    protocolContent,
    PROTOCOL_START,
    PROTOCOL_END,
    '<!-- Project-specific rules below are preserved across ai-kit upgrades -->'
  );
  if (!fs.existsSync(path.join(dir, 'CLAUDE.md'))) {
    fs.writeFileSync(path.join(dir, 'CLAUDE.md'), '@AGENTS.md\n', 'utf8');
  }
  mergeFileWithMarkers(
    path.join(dir, 'docs/blueprints/fullstack-core.md'),
    blueprintContent,
    BLUEPRINT_START,
    BLUEPRINT_END,
    '<!-- Project-specific architecture & contract notes below are preserved across ai-kit upgrades -->'
  );
}

export function initProject(targetDir = process.cwd(), mode = 'standard', options = {}) {
  const homeKit = getHomeKitDir(options.homeDir);
  const memDir = options.memoryDir || path.join(homeKit, 'memory');
  const globalAgents = path.join(homeKit, 'AGENTS.md');

  if (!fs.existsSync(globalAgents)) {
    installGlobal(mode, { homeDir: options.homeDir, memoryDir: memDir, skipMcpRegister: true });
  }

  const subRepoDirs = detectSubRepos(targetDir);
  const subRepoNames = subRepoDirs.map(d => path.basename(d));
  const discoveredLegacyDocs = discoverLegacyDocs(targetDir, subRepoDirs);
  const { stacks, manifests } = detectTechStack(targetDir, subRepoDirs);
  const lang = options.lang || resolveDisplayLang({ homeKitDir: homeKit });
  const blueprintContent = renderAdaptiveBlueprint({ stacks, lang });

  const protocolContent = fs.readFileSync(globalAgents, 'utf8');
  writeRootHarness(targetDir, protocolContent, blueprintContent);

  const queuePath = path.join(targetDir, 'docs/plans/queue.md');
  if (!fs.existsSync(queuePath)) {
    fs.writeFileSync(
      queuePath,
      '# Task Queue\n\n- [ ] Analyze project structure and populate `docs/project-map.md`\n- [ ] Align API contracts and core data models\n- [ ] Implement core endpoints and UI flows\n- [ ] Run Red-Blue adversarial checks and regression suite\n',
      'utf8'
    );
  }

  let strategy = options.subRepoStrategy;
  if (!strategy) {
    strategy = options.gitExclude ? 'pointer-excluded' : 'root-only';
  }
  if (!VALID_SUB_REPO_STRATEGIES.includes(strategy)) {
    throw new Error(`Invalid subRepoStrategy "${strategy}". Valid: ${VALID_SUB_REPO_STRATEGIES.join(', ')}`);
  }

  const skippedSubRepos = [];
  const excludedPaths = [];
  const subRepos = [];

  if (strategy === 'root-only') {
    for (const repoDir of subRepoDirs) {
      skippedSubRepos.push(path.basename(repoDir));
    }
  } else {
    for (const repoDir of subRepoDirs) {
      const name = path.basename(repoDir);
      const shouldExclude = strategy === 'pointer-excluded' ? options.gitExclude !== false : Boolean(options.gitExclude);

      if (strategy === 'pointer-excluded') {
        mergeFileWithMarkers(
          path.join(repoDir, 'AGENTS.md'),
          `# Workspace Pointer\n- Follow the root engineering protocol at \`../AGENTS.md\` and blueprints in \`../docs/\`.`,
          PROTOCOL_START,
          PROTOCOL_END,
          '<!-- Sub-repo specific notes below are preserved across ai-kit upgrades -->'
        );
        if (!fs.existsSync(path.join(repoDir, 'CLAUDE.md'))) {
          fs.writeFileSync(path.join(repoDir, 'CLAUDE.md'), '@AGENTS.md\n', 'utf8');
        }
        if (shouldExclude) {
          appendGitExclude(repoDir, ['AGENTS.md', 'CLAUDE.md']);
          excludedPaths.push(`${name}/AGENTS.md`, `${name}/CLAUDE.md`);
        }
      } else {
        writeRootHarness(repoDir, protocolContent, blueprintContent);
        if (shouldExclude) {
          appendGitExclude(repoDir, ['AGENTS.md', 'CLAUDE.md', 'docs/blueprints/fullstack-core.md']);
          excludedPaths.push(`${name}/AGENTS.md`, `${name}/CLAUDE.md`, `${name}/docs/blueprints/fullstack-core.md`);
        }
      }
      subRepos.push({ name, path: repoDir, strategy, gitExcluded: shouldExclude });
    }
  }

  const projectMapPath = path.join(targetDir, 'docs/project-map.md');
  if (!fs.existsSync(projectMapPath)) {
    fs.writeFileSync(projectMapPath, buildInitialProjectMap(targetDir, subRepoNames, stacks), 'utf8');
  }

  return {
    targetDir,
    queuePath,
    projectMapPath,
    subRepoStrategy: strategy,
    subRepos,
    skippedSubRepos,
    excludedPaths,
    discoveredLegacyDocs,
    detectedStacks: stacks,
    manifests
  };
}

export function runCli(argv = process.argv.slice(2)) {
  const [cmd, ...rest] = argv;

  if (cmd === 'install') {
    const { flagValue: lang, positionals } = parseFlagAndPositionals(rest, 'lang');
    const res = installGlobal(positionals[0] || 'standard', { lang });
    console.log(`AI-Kit installed at ${res.homeKit} (mode: ${res.mode}, lang: ${res.lang})`);
    console.log(`Claude Code slash commands installed at ${res.claudeCommandsDir}: ${res.commands.map(f => '/' + f.replace(/\.md$/, '')).join(', ')}`);
    if (res.mcpClients.length > 0) {
      console.log(`MCP server registered in: ${res.mcpClients.map(c => `${c.client} (${c.configPath})`).join(', ')}`);
    }
  } else if (cmd === 'mcp') {
    const { flagValue: lang } = parseFlagAndPositionals(rest, 'lang');
    startMcpStdioServer({ initProject, lang });
  } else if (cmd === 'lang') {
    const target = rest[0];
    if (!target) {
      console.log(JSON.stringify({ lang: resolveDisplayLang() }, null, 2));
    } else {
      console.log(JSON.stringify(setDisplayLang(target), null, 2));
    }
  } else if (cmd === 'register-mcp') {
    const clients = registerMcpClients();
    console.log(JSON.stringify({ registered: clients }, null, 2));
  } else if (cmd === 'init') {
    const gitExclude = rest.includes('--git-exclude');
    const { flagValue: subRepoStrategy, positionals } = parseFlagAndPositionals(
      rest.filter(a => a !== '--git-exclude'),
      'sub-repo-strategy'
    );
    const res = initProject(positionals[0] || process.cwd(), positionals[1] || 'standard', {
      gitExclude,
      subRepoStrategy
    });
    console.log(`AI-Kit project initialized at ${res.targetDir} (strategy: ${res.subRepoStrategy})`);
    if (res.skippedSubRepos.length > 0) {
      console.log(`Skipped sub-repositories (clean git status): ${res.skippedSubRepos.join(', ')}`);
    }
    if (res.subRepos.length > 0) {
      console.log(`Polyrepo sub-repositories initialized: ${res.subRepos.map(r => r.name).join(', ')}`);
    }
  } else if (cmd === 'check') {
    console.log(JSON.stringify(checkProjectDocs(rest[0] || process.cwd()), null, 2));
  } else if (cmd === 'memory') {
    const [sub, ...mArgs] = rest;
    if (sub === 'query') {
      console.log(JSON.stringify(queryMemory(mArgs.join(' ')), null, 2));
    } else if (sub === 'add') {
      const verified = mArgs.includes('--verified');
      const cleanArgs = mArgs.filter(a => a !== '--verified');
      const [type, topic, tags, ...ruleParts] = cleanArgs;
      console.log(JSON.stringify(addMemory(type, topic, tags, ruleParts.join(' '), verified), null, 2));
    } else if (sub === 'remove' || sub === 'delete') {
      console.log(JSON.stringify({ removed: removeMemory(mArgs.join(' ')) }, null, 2));
    } else {
      console.log(JSON.stringify(readAllMemories(), null, 2));
    }
  } else if (cmd === 'wt') {
    const [sub, ...wArgs] = rest;
    if (sub === 'add') {
      const info = createTaskWorktree(process.cwd(), wArgs.join(' '));
      console.log(JSON.stringify(info, null, 2));
    } else if (sub === 'remove') {
      cleanupTaskWorktree(process.cwd(), wArgs[0], wArgs[1] || '');
      console.log(JSON.stringify({ removed: wArgs[0] }, null, 2));
    } else {
      console.error('Usage: ai-kit wt <add <task-name> | remove <path> [branch]>');
      process.exitCode = 1;
    }
  } else {
    console.log('Usage: ai-kit <install [standard|autopilot] [--lang zh|en|bilingual] | lang [zh|en|bilingual] | mcp [--lang ...] | register-mcp | init [dir] | memory <list|query|add|remove> | wt <add|remove>>');
  }
}

const isDirectRun = (() => {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
  }
})();
if (isDirectRun) {
  runCli();
}
