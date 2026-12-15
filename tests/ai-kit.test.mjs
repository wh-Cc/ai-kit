import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { addMemory, queryMemory, removeMemory } from '../src/core/memory.mjs';
import { installGlobal, initProject, registerMcpClients, setDisplayLang } from '../bin/cli.mjs';
import { createMcpHandler } from '../src/core/mcp.mjs';
import { checkProjectDocs } from '../src/core/checker.mjs';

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
    assert.ok(fs.existsSync(path.join(initialized.targetDir, 'docs/project-map.md')));
    const mapText = fs.readFileSync(path.join(initialized.targetDir, 'docs/project-map.md'), 'utf8');
    assert.match(mapText, /TL;DR Summary/);
    assert.match(mapText, /Quick Lookup Index/);
    assert.match(mapText, /rollback\/restore script/);
    assert.ok(mapText.split('\n').length <= 180);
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

test('MCP handler supports initialize, tools, resources, and prompts', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-kit-mcp-'));
  const homeDir = path.join(tmpRoot, 'home');
  const memDir = path.join(homeDir, '.ai-kit', 'memory');
  const projectDir = path.join(tmpRoot, 'proj');
  fs.mkdirSync(projectDir, { recursive: true });

  try {
    const handler = createMcpHandler({
      initProject: (dir, mode, opts) => initProject(dir, mode, { ...opts, homeDir }),
      memoryDir: memDir
    });

    const initRes = await handler({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } });
    assert.equal(initRes.result.serverInfo.name, 'ai-kit');

    const toolsRes = await handler({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const toolNames = toolsRes.result.tools.map(t => t.name);
    assert.ok(toolNames.includes('ai_kit_init'));
    assert.ok(toolNames.includes('ai_kit_help'));
    assert.ok(toolNames.includes('ai_kit_memory_query'));

    const helpRes = await handler({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'ai_kit_help', arguments: { lang: 'zh' } }
    });
    assert.match(helpRes.result.content[0].text, /AI-Kit/);

    const projInitRes = await handler({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: { name: 'ai_kit_init', arguments: { projectDir, mode: 'standard' } }
    });
    assert.equal(projInitRes.result.isError, undefined);
    assert.ok(fs.existsSync(path.join(projectDir, 'AGENTS.md')));
    assert.ok(fs.existsSync(path.join(projectDir, 'docs/plans/queue.md')));

    const resRead = await handler({
      jsonrpc: '2.0',
      id: 5,
      method: 'resources/read',
      params: { uri: 'ai-kit://docs/guide-zh' }
    });
    assert.match(resRead.result.contents[0].text, /为什么它对 AI 极度友好/);

    const promptGet = await handler({
      jsonrpc: '2.0',
      id: 6,
      method: 'prompts/get',
      params: { name: 'init-project', arguments: { mode: 'autopilot' } }
    });
    assert.match(promptGet.result.messages[0].content.text, /ai_kit_init/);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('registerMcpClients registers ai-kit idempotently without clobbering existing servers', () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-kit-reg-'));
  try {
    const claudeJson = path.join(tmpHome, '.claude.json');
    fs.writeFileSync(
      claudeJson,
      JSON.stringify({ mcpServers: { existing: { type: 'stdio', command: 'echo' } } }, null, 2),
      'utf8'
    );
    fs.mkdirSync(path.join(tmpHome, '.gemini', 'antigravity'), { recursive: true });
    fs.mkdirSync(path.join(tmpHome, '.codex'), { recursive: true });
    const codexToml = path.join(tmpHome, '.codex', 'config.toml');
    fs.writeFileSync(codexToml, 'model = "gpt-5"\n', 'utf8');

    const first = registerMcpClients({ homeDir: tmpHome, cliPath: '/tmp/ai-kit/bin/cli.mjs' });
    assert.equal(first.length, 3);

    // Run a second time to verify idempotency
    registerMcpClients({ homeDir: tmpHome, cliPath: '/tmp/ai-kit/bin/cli.mjs' });

    const claudeData = JSON.parse(fs.readFileSync(claudeJson, 'utf8'));
    assert.ok(claudeData.mcpServers.existing);
    assert.deepEqual(claudeData.mcpServers['ai-kit'].args, ['/tmp/ai-kit/bin/cli.mjs', 'mcp']);

    const codexText = fs.readFileSync(codexToml, 'utf8');
    assert.equal(codexText.match(/\[mcp_servers\.ai-kit\]/g)?.length, 1);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('MCP tools support zh, en, and bilingual display languages', async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-kit-lang-'));
  try {
    const installed = installGlobal('standard', { homeDir: tmpHome, lang: 'en', skipMcpRegister: true });
    assert.equal(installed.lang, 'en');

    const enHandler = createMcpHandler({ homeKitDir: installed.homeKit });
    const enTools = await enHandler({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    assert.match(enTools.result.tools[0].description, /^Initialize AI-Kit/);

    setDisplayLang('bilingual', { homeDir: tmpHome });
    const biHandler = createMcpHandler({ homeKitDir: installed.homeKit });
    const biTools = await biHandler({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    assert.match(biTools.result.tools[0].description, /初始化 AI-Kit.*\(Initialize AI-Kit/);

    const zhHandler = createMcpHandler({ homeKitDir: installed.homeKit, lang: 'zh' });
    const zhTools = await zhHandler({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
    assert.match(zhTools.result.tools[0].description, /^在目标项目目录初始化/);

    const promptRes = await zhHandler({
      jsonrpc: '2.0',
      id: 4,
      method: 'prompts/get',
      params: { name: 'parallel-run', arguments: { requirements: 'auth and billing' } }
    });
    assert.match(promptRes.result.messages[0].content.text, /Antigravity/);
    assert.match(promptRes.result.messages[0].content.text, /do NOT shell out to external claude or codex CLIs/);
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('initProject polyrepo defaults to root-only (clean sub-repos) and supports pointer-excluded', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-kit-poly-'));
  const homeDir = path.join(tmpRoot, 'home');
  const workspaceDir = path.join(tmpRoot, 'workspace');
  const portalDir = path.join(workspaceDir, 'daimp-portal');
  const serviceDir = path.join(workspaceDir, 'daimp-service');

  fs.mkdirSync(homeDir, { recursive: true });
  fs.mkdirSync(portalDir, { recursive: true });
  fs.mkdirSync(serviceDir, { recursive: true });
  execFileSync('git', ['init'], { cwd: portalDir, stdio: 'pipe' });
  execFileSync('git', ['init'], { cwd: serviceDir, stdio: 'pipe' });

  try {
    // Default root-only leaves sub-repos completely untouched
    const rootRes = initProject(workspaceDir, 'standard', { homeDir });
    assert.equal(rootRes.subRepoStrategy, 'root-only');
    assert.deepEqual(rootRes.skippedSubRepos.sort(), ['daimp-portal', 'daimp-service']);
    assert.equal(execFileSync('git', ['status', '--short'], { cwd: portalDir, encoding: 'utf8' }).trim(), '');
    assert.equal(execFileSync('git', ['status', '--short'], { cwd: serviceDir, encoding: 'utf8' }).trim(), '');
    assert.equal(fs.existsSync(path.join(serviceDir, 'docs')), false);

    // pointer-excluded places lightweight pointers and excludes them from git
    const ptrRes = initProject(workspaceDir, 'standard', { homeDir, subRepoStrategy: 'pointer-excluded' });
    assert.equal(ptrRes.subRepos.length, 2);
    assert.ok(fs.existsSync(path.join(serviceDir, 'AGENTS.md')));
    assert.equal(fs.existsSync(path.join(serviceDir, 'docs/project-map.md')), false);
    assert.equal(execFileSync('git', ['status', '--short'], { cwd: serviceDir, encoding: 'utf8' }).trim(), '');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('initProject preserves custom AGENTS.md rules via markers and discovers legacy docs', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-kit-merge-'));
  const homeDir = path.join(tmpRoot, 'home');
  const projectDir = path.join(tmpRoot, 'app');
  fs.mkdirSync(path.join(projectDir, 'rules'), { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'aiDoc'), { recursive: true });
  fs.writeFileSync(path.join(projectDir, 'rules/backend.md'), '# Backend Rules\n', 'utf8');
  fs.writeFileSync(path.join(projectDir, 'aiDoc/arch.md'), '# Arch\n', 'utf8');

  try {
    const first = initProject(projectDir, 'standard', { homeDir });
    assert.ok(first.discoveredLegacyDocs.includes('rules/backend.md'));
    assert.ok(first.discoveredLegacyDocs.includes('aiDoc/arch.md'));

    const agentsPath = path.join(projectDir, 'AGENTS.md');
    const bpPath = path.join(projectDir, 'docs/blueprints/fullstack-core.md');
    fs.appendFileSync(agentsPath, '\n## Custom Project Redline\n- Never drop audit_log table.\n', 'utf8');
    fs.appendFileSync(bpPath, '\n## Custom Blueprint Rules\n- Keep DM8 sequence naming SEQ_*.\n', 'utf8');

    initProject(projectDir, 'autopilot', { homeDir });
    const updated = fs.readFileSync(agentsPath, 'utf8');
    const updatedBp = fs.readFileSync(bpPath, 'utf8');
    assert.match(updated, /Custom Project Redline/);
    assert.match(updated, /Never drop audit_log table/);
    assert.match(updatedBp, /Custom Blueprint Rules/);
    assert.match(updatedBp, /Keep DM8 sequence naming SEQ_\*/);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('adaptive blueprint detects RuoYi, DM8, and Vue 3 without conflicting pagination', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-kit-stack-'));
  const homeDir = path.join(tmpRoot, 'home');
  const workspaceDir = path.join(tmpRoot, 'platform');
  const portalDir = path.join(workspaceDir, 'daimp-portal');
  const serviceDir = path.join(workspaceDir, 'daimp-service');
  fs.mkdirSync(portalDir, { recursive: true });
  fs.mkdirSync(serviceDir, { recursive: true });
  execFileSync('git', ['init'], { cwd: portalDir, stdio: 'pipe' });
  execFileSync('git', ['init'], { cwd: serviceDir, stdio: 'pipe' });

  fs.writeFileSync(path.join(portalDir, 'package.json'), JSON.stringify({ dependencies: { vue: '^3.4.0' } }), 'utf8');
  fs.writeFileSync(
    path.join(serviceDir, 'pom.xml'),
    '<project><dependencies><dependency>spring-boot</dependency><dependency>ruoyi-common</dependency><dependency>DmJdbcDriver18</dependency></dependencies></project>',
    'utf8'
  );

  try {
    const res = initProject(workspaceDir, 'standard', { homeDir, lang: 'zh' });
    assert.ok(res.detectedStacks.includes('ruoyi'));
    assert.ok(res.detectedStacks.includes('dm8'));
    assert.ok(res.detectedStacks.includes('vue3'));

    const bp = fs.readFileSync(path.join(workspaceDir, 'docs/blueprints/fullstack-core.md'), 'utf8');
    assert.match(bp, /TableDataInfo/);
    assert.match(bp, /达梦 DM8/);
    assert.match(bp, /Vue 3/);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('checkProjectDocs flags line limits, broken links, and unfilled placeholders', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-kit-check-'));
  const homeDir = path.join(tmpRoot, 'home');
  const projectDir = path.join(tmpRoot, 'app');
  fs.mkdirSync(projectDir, { recursive: true });

  try {
    initProject(projectDir, 'standard', { homeDir });
    const mapPath = path.join(projectDir, 'docs/project-map.md');
    const longBody = Array.from({ length: 190 }, (_, i) => `- line ${i}`).join('\n');
    fs.writeFileSync(mapPath, `# Map\nSee [missing](src/missing.js)\n${longBody}\n`, 'utf8');

    const report = checkProjectDocs(projectDir);
    assert.equal(report.ok, false);
    assert.ok(report.errors.some(e => e.type === 'broken-link'));
    assert.ok(report.warnings.some(w => w.type === 'line-limit' && w.file === 'docs/project-map.md'));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
