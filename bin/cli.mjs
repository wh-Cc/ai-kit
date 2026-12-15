#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { ensureStore, addMemory, queryMemory, readAllMemories, removeMemory } from '../src/core/memory.mjs';
import { createTaskWorktree, cleanupTaskWorktree } from '../src/core/worktree.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC_DIR = path.resolve(__dirname, '../src');
const VALID_MODES = ['standard', 'autopilot'];

const MODE_BLOCKS = {
  standard: `## Execution Mode: Standard
- Confirm major architecture or schema changes concisely before implementation; execute approved tasks autonomously.`,
  autopilot: `## Execution Mode: Autopilot
- Execute queued tasks end-to-end autonomously; pause only for destructive actions, external production deploys, or ambiguous business trade-offs.`
};

export function getHomeKitDir(homeDir = os.homedir()) {
  return process.env.AI_KIT_HOME_DIR || path.join(homeDir, '.ai-kit');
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

  const baseRule = fs.readFileSync(path.join(SRC_DIR, 'rules/global.md'), 'utf8').trim();
  const compiled = `${baseRule}\n\n${MODE_BLOCKS[safeMode]}\n`;
  fs.writeFileSync(path.join(homeKit, 'AGENTS.md'), compiled, 'utf8');
  fs.writeFileSync(
    path.join(homeKit, 'config.json'),
    JSON.stringify({ mode: safeMode, updatedAt: new Date().toISOString() }, null, 2) + '\n',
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

  return { homeKit, mode: safeMode };
}

export function initProject(targetDir = process.cwd(), mode = 'standard', options = {}) {
  const homeKit = getHomeKitDir(options.homeDir);
  const memDir = options.memoryDir || path.join(homeKit, 'memory');
  const globalAgents = path.join(homeKit, 'AGENTS.md');

  if (!fs.existsSync(globalAgents)) {
    installGlobal(mode, { homeDir: options.homeDir, memoryDir: memDir });
  }

  fs.mkdirSync(path.join(targetDir, 'docs/plans'), { recursive: true });
  fs.mkdirSync(path.join(targetDir, 'docs/blueprints'), { recursive: true });

  const content = fs.readFileSync(globalAgents, 'utf8');
  fs.writeFileSync(path.join(targetDir, 'AGENTS.md'), content, 'utf8');
  fs.writeFileSync(path.join(targetDir, 'CLAUDE.md'), '@AGENTS.md\n', 'utf8');
  fs.copyFileSync(
    path.join(homeKit, 'blueprints/fullstack-core.md'),
    path.join(targetDir, 'docs/blueprints/fullstack-core.md')
  );

  const queuePath = path.join(targetDir, 'docs/plans/queue.md');
  if (!fs.existsSync(queuePath)) {
    fs.writeFileSync(
      queuePath,
      '# Task Queue\n\n- [ ] Align API contracts and core data models\n- [ ] Implement core endpoints and UI flows\n- [ ] Run Red-Blue adversarial checks and regression suite\n',
      'utf8'
    );
  }

  return { targetDir, queuePath };
}

export function runCli(argv = process.argv.slice(2)) {
  const [cmd, ...rest] = argv;

  if (cmd === 'install') {
    const res = installGlobal(rest[0] || 'standard');
    console.log(`AI-Kit installed at ${res.homeKit} (mode: ${res.mode})`);
  } else if (cmd === 'init') {
    const res = initProject(rest[0] || process.cwd(), rest[1] || 'standard');
    console.log(`AI-Kit project initialized at ${res.targetDir}`);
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
    console.log('Usage: ai-kit <install [standard|autopilot] | init [dir] | memory <list|query|add|remove> | wt <add|remove>>');
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirectRun) {
  runCli();
}
