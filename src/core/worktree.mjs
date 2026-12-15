#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function slugify(input) {
  return String(input || 'task')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'task';
}

export function createTaskWorktree(repoDir, taskName) {
  const slug = slugify(taskName);
  const branch = `feat/${slug}`;
  const wtDir = path.resolve(repoDir, '..', `${path.basename(repoDir)}-wt-${slug}`);

  execFileSync('git', ['worktree', 'add', '-b', branch, wtDir], {
    cwd: repoDir,
    stdio: 'pipe'
  });

  const planDir = path.join(wtDir, 'docs', 'plans');
  fs.mkdirSync(planDir, { recursive: true });
  const cardPath = path.join(planDir, `${slug}.md`);
  fs.writeFileSync(
    cardPath,
    `# Parallel Task Card: ${taskName}\n\n- Branch: \`${branch}\`\n- Scope: Keep changes strictly within this module/task.\n- Status: In Progress\n`,
    'utf8'
  );

  return {
    slug,
    branch,
    worktreeDir: wtDir,
    cardPath,
    starterPrompt: `Work inside ${wtDir} on branch ${branch} following docs/plans/${slug}.md and AGENTS.md. Keep changes scoped to this task and verify with tests.`
  };
}

export function cleanupTaskWorktree(repoDir, worktreeDir, branchName = '') {
  execFileSync('git', ['worktree', 'remove', '--force', worktreeDir], {
    cwd: repoDir,
    stdio: 'pipe'
  });
  if (branchName) {
    try {
      execFileSync('git', ['branch', '-D', branchName], {
        cwd: repoDir,
        stdio: 'pipe'
      });
    } catch {
      // Ignore if branch was already merged/removed
    }
  }
}
