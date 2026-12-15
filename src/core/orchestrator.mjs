import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { createTaskWorktree, cleanupTaskWorktree } from './worktree.mjs';

const RUNNERS = {
  claude: {
    cmd: 'claude',
    buildArgs: (prompt, opts) => [
      '-p',
      prompt,
      ...(opts.skipPermissions ? ['--dangerously-skip-permissions'] : ['--permission-mode', 'acceptEdits'])
    ]
  },
  codex: {
    cmd: 'codex',
    buildArgs: (prompt, opts) => [
      'exec',
      ...(opts.skipPermissions ? ['--dangerously-skip-permissions'] : ['--full-auto']),
      prompt
    ]
  }
};

export function getRunsDir(homeDir = os.homedir()) {
  const homeKit = process.env.AI_KIT_HOME_DIR || path.join(homeDir, '.ai-kit');
  return path.join(homeKit, 'runs');
}

function isCommandAvailable(cmd) {
  try {
    execFileSync('which', [cmd], { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

export function resolveRunner(preferred = 'auto') {
  if (preferred && preferred !== 'auto') {
    if (!RUNNERS[preferred]) {
      throw new Error(`Unsupported runner "${preferred}". Available: auto, ${Object.keys(RUNNERS).join(', ')}`);
    }
    return preferred;
  }
  for (const name of Object.keys(RUNNERS)) {
    if (isCommandAvailable(RUNNERS[name].cmd)) {
      return name;
    }
  }
  throw new Error('No supported headless AI CLI found in PATH (tried: claude, codex).');
}

function readRunState(runFile) {
  return JSON.parse(fs.readFileSync(runFile, 'utf8'));
}

function writeRunState(runFile, state) {
  fs.mkdirSync(path.dirname(runFile), { recursive: true });
  fs.writeFileSync(runFile, JSON.stringify(state, null, 2) + '\n', 'utf8');
}

function buildWorkerPrompt(task, cardPath) {
  return [
    `You are working in an isolated git worktree for task "${task.name}".`,
    `Read ${cardPath} and AGENTS.md (if present) first.`,
    `Task requirement:\n${task.prompt}`,
    'Keep all changes scoped to this task, run relevant tests before finishing, and leave a concise summary.'
  ].join('\n\n');
}

function isPidAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function readLogTail(logPath, maxLines = 20) {
  if (!logPath || !fs.existsSync(logPath)) return '';
  const lines = fs.readFileSync(logPath, 'utf8').trim().split('\n');
  return lines.slice(-maxLines).join('\n');
}

/**
 * Create isolated git worktrees and spawn concurrent headless AI worker processes.
 */
export async function startParallelRun({
  repoDir = process.cwd(),
  tasks = [],
  runner = 'auto',
  wait = false,
  skipPermissions = false,
  homeDir = os.homedir(),
  spawnImpl = spawn
} = {}) {
  if (!Array.isArray(tasks) || tasks.length === 0) {
    throw new Error('At least one task ({ name, prompt }) is required.');
  }

  const resolvedRepo = path.resolve(repoDir);
  const resolvedRunner = resolveRunner(runner);
  const runnerSpec = RUNNERS[resolvedRunner];
  const runId = `run-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
  const runsDir = getRunsDir(homeDir);
  const logsDir = path.join(runsDir, runId);
  const runFile = path.join(runsDir, `${runId}.json`);
  fs.mkdirSync(logsDir, { recursive: true });

  const state = {
    runId,
    repoDir: resolvedRepo,
    runner: resolvedRunner,
    createdAt: new Date().toISOString(),
    tasks: []
  };

  const completionPromises = [];

  for (const item of tasks) {
    const taskName = item.name || 'task';
    const wt = createTaskWorktree(resolvedRepo, taskName);
    const fullPrompt = buildWorkerPrompt({ name: taskName, prompt: item.prompt || taskName }, wt.cardPath);
    const logPath = path.join(logsDir, `${wt.slug}.log`);
    const logFd = fs.openSync(logPath, 'a');

    const args = runnerSpec.buildArgs(fullPrompt, { skipPermissions });
    const child = spawnImpl(runnerSpec.cmd, args, {
      cwd: wt.worktreeDir,
      detached: !wait,
      stdio: ['ignore', logFd, logFd]
    });
    fs.closeSync(logFd);

    const taskRecord = {
      name: taskName,
      slug: wt.slug,
      branch: wt.branch,
      worktreeDir: wt.worktreeDir,
      cardPath: wt.cardPath,
      logPath,
      pid: child.pid || null,
      status: 'running',
      exitCode: null,
      startedAt: new Date().toISOString(),
      finishedAt: null
    };
    state.tasks.push(taskRecord);

    const done = new Promise(resolve => {
      child.on('error', err => {
        fs.appendFileSync(logPath, `\n[ai-kit orchestrator error] ${err.message}\n`);
        const latest = readRunState(runFile);
        const target = latest.tasks.find(t => t.slug === wt.slug);
        if (target) {
          target.status = 'failed';
          target.exitCode = -1;
          target.finishedAt = new Date().toISOString();
          writeRunState(runFile, latest);
        }
        resolve();
      });

      child.on('exit', code => {
        const latest = readRunState(runFile);
        const target = latest.tasks.find(t => t.slug === wt.slug);
        if (target) {
          target.status = code === 0 ? 'succeeded' : 'failed';
          target.exitCode = code;
          target.finishedAt = new Date().toISOString();
          writeRunState(runFile, latest);
        }
        resolve();
      });
    });

    if (!wait && typeof child.unref === 'function') {
      child.unref();
    }
    completionPromises.push(done);
  }

  writeRunState(runFile, state);

  if (wait) {
    await Promise.all(completionPromises);
    return getParallelRunStatus(runId, { homeDir });
  }

  return readRunState(runFile);
}

/**
 * Inspect status and recent logs of a parallel run (defaults to latest run).
 */
export function getParallelRunStatus(runId, { homeDir = os.homedir() } = {}) {
  const runsDir = getRunsDir(homeDir);
  if (!fs.existsSync(runsDir)) {
    throw new Error('No parallel runs found.');
  }

  let targetId = runId;
  if (!targetId) {
    const files = fs
      .readdirSync(runsDir)
      .filter(f => f.endsWith('.json'))
      .sort()
      .reverse();
    if (files.length === 0) throw new Error('No parallel runs found.');
    targetId = files[0].replace(/\.json$/, '');
  }

  const runFile = path.join(runsDir, `${targetId}.json`);
  if (!fs.existsSync(runFile)) {
    throw new Error(`Parallel run not found: ${targetId}`);
  }

  const state = readRunState(runFile);
  let dirty = false;
  for (const task of state.tasks) {
    if (task.status === 'running' && task.pid && !isPidAlive(task.pid)) {
      // Process exited after parent MCP call returned
      task.status = 'finished';
      task.finishedAt = task.finishedAt || new Date().toISOString();
      dirty = true;
    }
    task.logTail = readLogTail(task.logPath, 15);
  }
  if (dirty) {
    writeRunState(runFile, state);
  }
  return state;
}

/**
 * Commit any pending changes in succeeded/finished worktrees, merge back, and optionally clean up.
 */
export function mergeParallelRun(runId, { cleanup = true, homeDir = os.homedir() } = {}) {
  const state = getParallelRunStatus(runId, { homeDir });
  const results = [];

  for (const task of state.tasks) {
    if (task.status === 'running') {
      results.push({ slug: task.slug, branch: task.branch, merged: false, reason: 'still running' });
      continue;
    }
    if (task.status === 'failed') {
      results.push({ slug: task.slug, branch: task.branch, merged: false, reason: `failed (exit ${task.exitCode})` });
      continue;
    }

    try {
      const pending = execFileSync('git', ['status', '--porcelain'], {
        cwd: task.worktreeDir,
        encoding: 'utf8'
      }).trim();
      if (pending) {
        execFileSync('git', ['add', '-A'], { cwd: task.worktreeDir, stdio: 'pipe' });
        execFileSync('git', ['commit', '-m', `feat(${task.slug}): complete parallel task`], {
          cwd: task.worktreeDir,
          stdio: 'pipe'
        });
      }

      execFileSync('git', ['merge', '--no-ff', task.branch, '-m', `Merge ${task.branch}`], {
        cwd: state.repoDir,
        stdio: 'pipe'
      });

      if (cleanup) {
        cleanupTaskWorktree(state.repoDir, task.worktreeDir, task.branch);
      }
      results.push({ slug: task.slug, branch: task.branch, merged: true, cleanedUp: cleanup });
    } catch (err) {
      try {
        execFileSync('git', ['merge', '--abort'], { cwd: state.repoDir, stdio: 'pipe' });
      } catch {
        // Not in merge state
      }
      results.push({ slug: task.slug, branch: task.branch, merged: false, reason: err.message });
    }
  }

  return { runId: state.runId, repoDir: state.repoDir, results };
}
