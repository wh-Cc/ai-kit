#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const DEFAULT_MEM_DIR = path.join(os.homedir(), '.ai-kit', 'memory');

const SYNONYMS = {
  balance: ['credit', 'credits', 'wallet', 'billing', 'payment', 'quota', 'ledger'],
  auth: ['permission', 'permissions', 'rbac', 'tenant', 'idor', 'role', 'roles', 'login', 'session'],
  concurrency: ['race', 'lock', 'atomic', 'idempotency', 'idempotent', 'duplicate', 'transaction'],
  browser: ['e2e', 'playwright', 'puppeteer', 'headless', 'chrome-headless-shell', 'cleanup']
};

export function getMemoryFiles(memDir = process.env.AI_KIT_MEMORY_DIR || DEFAULT_MEM_DIR) {
  return {
    pitfall: path.join(memDir, 'pitfalls.jsonl'),
    domain: path.join(memDir, 'domain.jsonl'),
    style: path.join(memDir, 'style.jsonl')
  };
}

export function ensureStore(memDir = process.env.AI_KIT_MEMORY_DIR || DEFAULT_MEM_DIR) {
  fs.mkdirSync(memDir, { recursive: true });
  const files = getMemoryFiles(memDir);
  for (const file of Object.values(files)) {
    if (!fs.existsSync(file)) {
      fs.writeFileSync(file, '', 'utf8');
    }
  }
  return files;
}

export function readAllMemories(memDir = process.env.AI_KIT_MEMORY_DIR || DEFAULT_MEM_DIR) {
  const files = ensureStore(memDir);
  const entries = [];
  for (const [type, file] of Object.entries(files)) {
    const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
    for (const line of lines) {
      try {
        entries.push({ type, ...JSON.parse(line) });
      } catch {
        // Skip malformed lines safely
      }
    }
  }
  return entries;
}

export function expandTokens(raw) {
  const tokens = new Set(
    String(raw || '')
      .toLowerCase()
      .split(/[\s,_;:!?/\\|()\[\]{}"'<>-]+/)
      .filter(Boolean)
  );
  for (const token of [...tokens]) {
    for (const [root, group] of Object.entries(SYNONYMS)) {
      if (root === token || group.includes(token)) {
        tokens.add(root);
        for (const syn of group) tokens.add(syn);
      }
    }
  }
  return [...tokens];
}

export function queryMemory(queryText, limit = 8, memDir = process.env.AI_KIT_MEMORY_DIR || DEFAULT_MEM_DIR) {
  const tokens = expandTokens(queryText);
  const all = readAllMemories(memDir);
  if (tokens.length === 0) return all.slice(0, limit);

  const scored = all
    .map(item => {
      const hay = `${item.topic || ''} ${(item.tags || []).join(' ')} ${item.rule || ''}`.toLowerCase();
      let score = 0;
      for (const token of tokens) {
        if (hay.includes(token)) score += 1;
      }
      return { item, score };
    })
    .filter(entry => entry.score > 0);

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(entry => entry.item);
}

export function addMemory(type, topic, tags, rule, verified = false, memDir = process.env.AI_KIT_MEMORY_DIR || DEFAULT_MEM_DIR) {
  if (!verified) {
    throw new Error('Pollution Gate: Memory must be verified before saving (pass verified=true or --verified).');
  }
  const files = ensureStore(memDir);
  if (!files[type]) {
    throw new Error(`Invalid memory type "${type}". Expected one of: pitfall, domain, style`);
  }
  const cleanTopic = String(topic || '').trim();
  if (!cleanTopic) {
    throw new Error('Topic is required.');
  }
  const cleanRule = String(rule || '').trim().slice(0, 180);
  if (cleanRule.length < 15) {
    throw new Error('Rule must be at least 15 characters after trimming.');
  }

  const normalizedTags = Array.isArray(tags)
    ? tags.map(t => String(t).trim().toLowerCase()).filter(Boolean)
    : String(tags || '')
        .split(',')
        .map(t => t.trim().toLowerCase())
        .filter(Boolean);

  const targetFile = files[type];
  const existing = fs
    .readFileSync(targetFile, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map(line => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .filter(entry => entry.topic !== cleanTopic);

  const record = {
    topic: cleanTopic,
    tags: normalizedTags,
    rule: cleanRule,
    updatedAt: new Date().toISOString()
  };

  existing.push(record);
  fs.writeFileSync(targetFile, existing.map(e => JSON.stringify(e)).join('\n') + '\n', 'utf8');
  return { type, ...record };
}

export function removeMemory(topicOrQuery, memDir = process.env.AI_KIT_MEMORY_DIR || DEFAULT_MEM_DIR) {
  const files = ensureStore(memDir);
  const needle = String(topicOrQuery || '').trim().toLowerCase();
  if (!needle) return 0;

  let removedCount = 0;
  for (const file of Object.values(files)) {
    const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
    const kept = [];
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line);
        const matches =
          String(parsed.topic || '').toLowerCase() === needle ||
          String(parsed.topic || '').toLowerCase().includes(needle) ||
          String(parsed.rule || '').toLowerCase().includes(needle);
        if (matches) {
          removedCount += 1;
        } else {
          kept.push(JSON.stringify(parsed));
        }
      } catch {
        kept.push(line);
      }
    }
    fs.writeFileSync(file, kept.length > 0 ? kept.join('\n') + '\n' : '', 'utf8');
  }
  return removedCount;
}

function runCli(argv = process.argv.slice(2)) {
  const [cmd, ...args] = argv;
  if (!cmd) return;

  if (cmd === 'query') {
    const results = queryMemory(args.join(' '));
    console.log(JSON.stringify(results, null, 2));
  } else if (cmd === 'add') {
    const hasVerified = args.includes('--verified');
    const filtered = args.filter(a => a !== '--verified');
    const [type, topic, tags, ...ruleParts] = filtered;
    const rule = ruleParts.join(' ');
    const saved = addMemory(type, topic, tags, rule, hasVerified);
    console.log(JSON.stringify(saved, null, 2));
  } else if (cmd === 'remove' || cmd === 'delete') {
    const count = removeMemory(args.join(' '));
    console.log(JSON.stringify({ removed: count }, null, 2));
  } else if (cmd === 'list') {
    console.log(JSON.stringify(readAllMemories(), null, 2));
  } else {
    console.error('Unknown memory command. Use: query | add | remove | list');
    process.exitCode = 1;
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  runCli();
}
