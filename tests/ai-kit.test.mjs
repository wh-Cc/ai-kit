import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { addMemory, queryMemory, removeMemory } from '../src/core/memory.mjs';
import { installGlobal, initProject } from '../bin/cli.mjs';

test('memory pollution gate blocks unverified writes and accepts verified entries', () => {
  const memDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-kit-mem-'));
  try {
    assert.throws(() => {
      addMemory('pitfall', 'unverified-rule', ['test'], 'This rule was not verified yet', false, memDir);
    }, /Pollution Gate/);

    addMemory(
      'pitfall',
      'atomic-credit-deduction',
      ['billing', 'concurrency'],
      'Use atomic conditional DB updates and idempotency keys when deducting credits.',
      true,
      memDir
    );

    const hits = queryMemory('balance race condition', 8, memDir);
    assert.equal(hits.length, 1);
    assert.equal(hits[0].topic, 'atomic-credit-deduction');

    const removed = removeMemory('atomic-credit-deduction', memDir);
    assert.equal(removed, 1);
    assert.equal(queryMemory('balance race condition', 8, memDir).length, 0);
  } finally {
    fs.rmSync(memDir, { recursive: true, force: true });
  }
});

test('installGlobal and initProject generate AGENTS.md, CLAUDE.md, blueprint, and queue.md', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-kit-env-'));
  const homeDir = path.join(tmpRoot, 'home');
  const projectDir = path.join(tmpRoot, 'app');
  fs.mkdirSync(homeDir, { recursive: true });
  fs.mkdirSync(projectDir, { recursive: true });

  try {
    const installed = installGlobal('autopilot', { homeDir });
    assert.ok(fs.existsSync(path.join(installed.homeKit, 'AGENTS.md')));
    assert.ok(fs.existsSync(path.join(installed.homeKit, 'blueprints/fullstack-core.md')));
    assert.ok(fs.existsSync(path.join(installed.claudeCommandsDir, 'ai-kit-init.md')));
    assert.ok(fs.existsSync(path.join(installed.claudeCommandsDir, 'ai-kit-redblue.md')));
    assert.ok(fs.existsSync(path.join(installed.claudeCommandsDir, 'ai-kit-wt.md')));
    assert.ok(fs.existsSync(path.join(installed.claudeCommandsDir, 'ai-kit-mem.md')));
    const initCmdContent = fs.readFileSync(path.join(installed.claudeCommandsDir, 'ai-kit-init.md'), 'utf8');
    assert.match(initCmdContent, /ai-kit init/);

    const initialized = initProject(projectDir, 'autopilot', { homeDir });
    assert.ok(fs.existsSync(path.join(initialized.targetDir, 'AGENTS.md')));
    assert.ok(fs.existsSync(path.join(initialized.targetDir, 'CLAUDE.md')));
    assert.ok(fs.existsSync(path.join(initialized.targetDir, 'docs/blueprints/fullstack-core.md')));
    assert.ok(fs.existsSync(initialized.queuePath));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('worktree creation and cleanup work in a git repository', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-kit-wt-'));
  const repoDir = path.join(tmpRoot, 'repo');
  fs.mkdirSync(repoDir, { recursive: true });
  execFileSync('git', ['init'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['config', 'user.email', 'dev@example.com'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['config', 'user.name', 'Dev'], { cwd: repoDir, stdio: 'pipe' });
  fs.writeFileSync(path.join(repoDir, 'README.md'), '# Demo\n', 'utf8');
  execFileSync('git', ['add', '.'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['commit', '-m', 'init'], { cwd: repoDir, stdio: 'pipe' });

  const cliPath = path.resolve('bin/cli.mjs');
  const out = JSON.parse(
    execFileSync('node', [cliPath, 'wt', 'add', 'billing-service'], { cwd: repoDir, encoding: 'utf8' })
  );
  assert.ok(fs.existsSync(out.worktreeDir));
  assert.ok(fs.existsSync(out.cardPath));

  execFileSync('node', [cliPath, 'wt', 'remove', out.worktreeDir, out.branch], {
    cwd: repoDir,
    stdio: 'pipe'
  });
  assert.equal(fs.existsSync(out.worktreeDir), false);
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});
