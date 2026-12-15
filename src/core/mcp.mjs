import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { addMemory, queryMemory, readAllMemories, removeMemory } from './memory.mjs';
import { createTaskWorktree, cleanupTaskWorktree } from './worktree.mjs';
import { startParallelRun, getParallelRunStatus, mergeParallelRun } from './orchestrator.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const SUPPORTED_PROTOCOL_VERSION = '2024-11-05';
export const VALID_LANGS = ['zh', 'en', 'bilingual'];

/**
 * Resolve display language from explicit arg, env AI_KIT_LANG, or ~/.ai-kit/config.json.
 */
export function resolveDisplayLang({ lang, homeKitDir } = {}) {
  if (lang && VALID_LANGS.includes(lang)) return lang;
  const envLang = process.env.AI_KIT_LANG;
  if (envLang && VALID_LANGS.includes(envLang)) return envLang;

  const kitDir = homeKitDir || process.env.AI_KIT_HOME_DIR || path.join(os.homedir(), '.ai-kit');
  const configPath = path.join(kitDir, 'config.json');
  if (fs.existsSync(configPath)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (cfg.lang && VALID_LANGS.includes(cfg.lang)) return cfg.lang;
    } catch {
      // Ignore malformed config and fall back to default
    }
  }
  return 'zh';
}

function pickText(entry, lang) {
  if (typeof entry === 'string') return entry;
  if (lang === 'en') return entry.en;
  if (lang === 'bilingual') return `${entry.zh} (${entry.en})`;
  return entry.zh;
}

function readPackageFile(relPath) {
  const fullPath = path.join(ROOT_DIR, relPath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Resource file not found: ${relPath}`);
  }
  return fs.readFileSync(fullPath, 'utf8');
}

const TOOL_DEFS = [
  {
    name: 'ai_kit_init',
    description: {
      zh: '在目标项目目录初始化 AI-Kit 工程规范（生成 AGENTS.md、CLAUDE.md、docs/blueprints/fullstack-core.md 和 docs/plans/queue.md）。',
      en: 'Initialize AI-Kit engineering harness (AGENTS.md, CLAUDE.md, docs/blueprints/fullstack-core.md, docs/plans/queue.md) in a target project directory.'
    },
    properties: {
      projectDir: {
        type: 'string',
        description: {
          zh: '目标项目目录的绝对路径（默认当前工作目录）。',
          en: 'Absolute path to the target project directory (defaults to current working directory).'
        }
      },
      mode: {
        type: 'string',
        enum: ['standard', 'autopilot'],
        description: {
          zh: '执行模式：standard（重大变更前确认）或 autopilot（队列任务端到端自动执行）。',
          en: 'Execution mode: standard (confirm major changes) or autopilot (end-to-end execution).'
        }
      }
    }
  },
  {
    name: 'ai_kit_memory_query',
    description: {
      zh: '通过关键词与同义词检索个人私有记忆（~/.ai-kit/memory/）。',
      en: 'Query personal private memories (~/.ai-kit/memory/) using keyword and synonym matching.'
    },
    properties: {
      query: {
        type: 'string',
        description: { zh: '搜索关键词或问题描述。', en: 'Search keywords or problem description.' }
      },
      limit: {
        type: 'number',
        description: { zh: '最多返回条数（默认 8）。', en: 'Maximum number of matched entries (default 8).' }
      }
    },
    required: ['query']
  },
  {
    name: 'ai_kit_memory_add',
    description: {
      zh: '将经过验证的规则保存到个人私有记忆（~/.ai-kit/memory/）。启用防污染门禁：verified 必须为 true。',
      en: 'Save a verified rule into personal private memory (~/.ai-kit/memory/). Enforces pollution gate: verified must be true.'
    },
    properties: {
      type: {
        type: 'string',
        enum: ['pitfall', 'domain', 'style'],
        description: { zh: '记忆分类：pitfall（踩坑）、domain（业务规则）、style（个人习惯）。', en: 'Memory store category.' }
      },
      topic: {
        type: 'string',
        description: { zh: '唯一的短横线主题标识（如 atomic-credit）。', en: 'Unique kebab-case topic identifier.' }
      },
      tags: {
        type: 'array',
        items: { type: 'string' },
        description: { zh: '用于检索的关键词标签列表。', en: 'Keywords/tags for retrieval.' }
      },
      rule: {
        type: 'string',
        description: { zh: '精炼可复用的规则内容（15-240 字符）。', en: 'Concise transferable rule (15-240 chars).' }
      },
      verified: {
        type: 'boolean',
        description: { zh: '必须为 true（经测试、红蓝审计或用户明确确认）。', en: 'Must be true (verified by tests, Red-Blue audit, or user approval).' }
      }
    },
    required: ['type', 'topic', 'rule', 'verified']
  },
  {
    name: 'ai_kit_memory_list',
    description: {
      zh: '列出个人私有记忆库（~/.ai-kit/memory/）中的所有条目。',
      en: 'List all entries in personal private memory (~/.ai-kit/memory/).'
    },
    properties: {}
  },
  {
    name: 'ai_kit_memory_remove',
    description: {
      zh: '按 topic 删除个人私有记忆库中的对应条目。',
      en: 'Remove personal private memory entries matching a topic.'
    },
    properties: {
      topic: {
        type: 'string',
        description: { zh: '要删除的精确 topic 标识。', en: 'Exact topic identifier to remove.' }
      }
    },
    required: ['topic']
  },
  {
    name: 'ai_kit_worktree_add',
    description: {
      zh: '为并行开发创建隔离的 git worktree 与作用域任务卡（docs/plans/<task>.md）。',
      en: 'Create an isolated git worktree and a scoped task card (docs/plans/<task>.md) for parallel development.'
    },
    properties: {
      repoDir: {
        type: 'string',
        description: { zh: 'Git 仓库根目录绝对路径（默认当前工作目录）。', en: 'Absolute path to the git repository root (defaults to cwd).' }
      },
      taskName: {
        type: 'string',
        description: { zh: '简短的任务名称（如 billing-service）。', en: 'Short task name (e.g., billing-service).' }
      }
    },
    required: ['taskName']
  },
  {
    name: 'ai_kit_worktree_remove',
    description: {
      zh: '清理指定的 git worktree 并可选删除对应的特性分支。',
      en: 'Remove a git worktree and optionally delete its feature branch.'
    },
    properties: {
      repoDir: {
        type: 'string',
        description: { zh: '主 Git 仓库根目录绝对路径（默认当前工作目录）。', en: 'Absolute path to the main git repository root (defaults to cwd).' }
      },
      worktreeDir: {
        type: 'string',
        description: { zh: '要移除的 worktree 目录路径。', en: 'Path to the worktree directory to remove.' }
      },
      branch: {
        type: 'string',
        description: { zh: '可选：要一并删除的分支名（如 feat/billing-service）。', en: 'Optional branch name to delete (e.g., feat/billing-service).' }
      }
    },
    required: ['worktreeDir']
  },
  {
    name: 'ai_kit_help',
    description: {
      zh: '返回 AI-Kit 完整使用指南与 MCP 工具说明文档。',
      en: 'Return the complete AI-Kit user guide and tool documentation.'
    },
    properties: {
      lang: {
        type: 'string',
        enum: ['zh', 'en'],
        description: { zh: '文档语言：zh（简体中文）或 en（英文），默认使用当前配置语言。', en: 'Documentation language: zh (Simplified Chinese) or en (English).' }
      }
    }
  },
  {
    name: 'ai_kit_parallel_run',
    description: {
      zh: '全自动多进程并行开发：为每个任务自动创建隔离 git worktree，并发拉起多个无头 AI 子进程（claude / codex）同时执行。',
      en: 'Fully automated multi-process development: create isolated git worktrees and spawn concurrent headless AI worker processes (claude / codex).'
    },
    properties: {
      repoDir: {
        type: 'string',
        description: { zh: 'Git 仓库根目录绝对路径（默认当前工作目录）。', en: 'Absolute path to the git repository root (defaults to cwd).' }
      },
      tasks: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: { zh: '短横线任务名（如 auth-api）。', en: 'Kebab-case task name.' } },
            prompt: { type: 'string', description: { zh: '交给该独立进程的完整开发需求。', en: 'Task requirement prompt for this worker process.' } }
          },
          required: ['name', 'prompt']
        },
        description: { zh: '要并发执行的子任务列表。', en: 'List of tasks to run concurrently.' }
      },
      runner: {
        type: 'string',
        enum: ['auto', 'claude', 'codex'],
        description: { zh: '无头执行器：auto（自动检测）、claude 或 codex。', en: 'Headless CLI runner: auto, claude, or codex.' }
      },
      wait: {
        type: 'boolean',
        description: { zh: '是否同步等待全部进程结束（默认 false，后台并发执行并立即返回 runId）。', en: 'Wait for all processes to finish (default false).' }
      },
      skipPermissions: {
        type: 'boolean',
        description: { zh: '是否在隔离 worktree 中跳过权限确认以实现无人值守执行（默认 false）。', en: 'Bypass permission prompts in isolated worktrees (default false).' }
      }
    },
    required: ['tasks']
  },
  {
    name: 'ai_kit_parallel_status',
    description: {
      zh: '查询多进程并行任务的实时状态、退出码与最新日志输出。',
      en: 'Inspect status, exit codes, and recent logs of a parallel multi-process run.'
    },
    properties: {
      runId: {
        type: 'string',
        description: { zh: '可选：并行任务 runId（留空则查询最近一次运行）。', en: 'Optional runId (defaults to the latest run).' }
      }
    }
  },
  {
    name: 'ai_kit_parallel_merge',
    description: {
      zh: '将已完成的并行开发 worktree 分支自动提交并合并回主分支，合并成功后自动清理临时 worktree。',
      en: 'Commit and merge completed parallel worktree branches back to the main branch and clean up.'
    },
    properties: {
      runId: {
        type: 'string',
        description: { zh: '可选：并行任务 runId（留空则处理最近一次运行）。', en: 'Optional runId (defaults to the latest run).' }
      },
      cleanup: {
        type: 'boolean',
        description: { zh: '合并成功后是否自动清理 worktree 与临时分支（默认 true）。', en: 'Clean up worktree and branch after merge (default true).' }
      }
    }
  }
];

const RESOURCE_DEFS = [
  {
    uri: 'ai-kit://docs/guide-zh',
    name: { zh: 'AI-Kit 中文使用指南', en: 'AI-Kit Chinese Guide' },
    description: { zh: 'AI-Kit 完整中文安装、MCP 工具、斜杠命令与日常工作流说明', en: 'Complete Chinese documentation for AI-Kit' },
    mimeType: 'text/markdown',
    file: 'README.zh-CN.md'
  },
  {
    uri: 'ai-kit://docs/guide-en',
    name: { zh: 'AI-Kit 英文使用指南', en: 'AI-Kit English Guide' },
    description: { zh: 'AI-Kit 英文安装、MCP 服务与工作流文档', en: 'Complete English documentation for AI-Kit CLI, MCP server, and workflows' },
    mimeType: 'text/markdown',
    file: 'README.md'
  },
  {
    uri: 'ai-kit://rules/global',
    name: { zh: 'AI-Kit 全局工程协议', en: 'AI-Kit Global Engineering Protocol' },
    description: { zh: '跨工具工程规范与多语言交互协议', en: 'Vendor-neutral engineering & multilingual interaction rules' },
    mimeType: 'text/markdown',
    file: 'src/rules/global.md'
  },
  {
    uri: 'ai-kit://blueprints/fullstack-core',
    name: { zh: 'Fullstack Core 全栈蓝图', en: 'Fullstack Core Blueprint' },
    description: { zh: '契约优先、零信任服务端鉴权、原子并发变更与 UI 状态基线', en: 'Contract-first, zero-trust auth, atomic mutations, and UI state baseline' },
    mimeType: 'text/markdown',
    file: 'src/blueprints/fullstack-core.md'
  }
];

const PROMPT_DEFS = [
  {
    name: 'init-project',
    description: { zh: '在当前项目初始化 AI-Kit 工程规范', en: 'Initialize AI-Kit engineering harness in the current project' },
    arguments: [
      {
        name: 'mode',
        description: { zh: 'standard 或 autopilot（默认 standard）', en: 'standard or autopilot (default: standard)' },
        required: false
      }
    ]
  },
  {
    name: 'red-blue-audit',
    description: { zh: '对指定模块或接口执行红蓝对抗安全与边界审计', en: 'Run Red-Blue adversarial verification on a module or endpoint' },
    arguments: [
      {
        name: 'target',
        description: { zh: '目标模块、接口或功能名称', en: 'Target module, API endpoint, or feature' },
        required: true
      }
    ]
  },
  {
    name: 'parallel-worktree',
    description: { zh: '创建隔离的 git worktree 与任务卡用于并行开发', en: 'Spin up an isolated git worktree and task card for parallel work' },
    arguments: [
      {
        name: 'taskName',
        description: { zh: '简短的短横线任务名', en: 'Short kebab-case task name' },
        required: true
      }
    ]
  },
  {
    name: 'parallel-run',
    description: { zh: '全自动拆解需求并拉起多个独立进程并发开发、监控与合并', en: 'Automatically split requirements and run multiple headless processes in parallel' },
    arguments: [
      {
        name: 'requirements',
        description: { zh: '需要并行开发的多项需求描述', en: 'Requirements to split into parallel worker processes' },
        required: true
      }
    ]
  }
];

function localizeSchemaProps(props, lang) {
  const out = {};
  for (const [key, prop] of Object.entries(props || {})) {
    const next = { ...prop };
    if (next.description) next.description = pickText(next.description, lang);
    if (next.items && next.items.properties) {
      next.items = { ...next.items, properties: localizeSchemaProps(next.items.properties, lang) };
    }
    out[key] = next;
  }
  return out;
}

function localizeTools(lang) {
  return TOOL_DEFS.map(tool => {
    const schema = { type: 'object', properties: localizeSchemaProps(tool.properties, lang) };
    if (tool.required) schema.required = tool.required;
    return {
      name: tool.name,
      description: pickText(tool.description, lang),
      inputSchema: schema
    };
  });
}

function localizeResources(lang) {
  return RESOURCE_DEFS.map(r => ({
    uri: r.uri,
    name: pickText(r.name, lang),
    description: pickText(r.description, lang),
    mimeType: r.mimeType
  }));
}

function localizePrompts(lang) {
  return PROMPT_DEFS.map(p => ({
    name: p.name,
    description: pickText(p.description, lang),
    arguments: p.arguments.map(a => ({ ...a, description: pickText(a.description, lang) }))
  }));
}

/**
 * Create a stateless MCP JSON-RPC request handler for AI-Kit.
 */
export function createMcpHandler({ initProject, memoryDir, lang, homeKitDir } = {}) {
  const displayLang = resolveDisplayLang({ lang, homeKitDir });

  async function handleToolCall(name, args = {}) {
    if (name === 'ai_kit_init') {
      if (typeof initProject !== 'function') {
        throw new Error('initProject handler is not configured.');
      }
      const targetDir = args.projectDir ? path.resolve(args.projectDir) : process.cwd();
      const mode = args.mode === 'autopilot' ? 'autopilot' : 'standard';
      const res = initProject(targetDir, mode, memoryDir ? { memoryDir } : {});
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                ok: true,
                targetDir: res.targetDir,
                queuePath: res.queuePath,
                generated: [
                  'AGENTS.md',
                  'CLAUDE.md',
                  'docs/blueprints/fullstack-core.md',
                  'docs/plans/queue.md'
                ]
              },
              null,
              2
            )
          }
        ]
      };
    }

    if (name === 'ai_kit_memory_query') {
      const hits = queryMemory(args.query || '', args.limit || 8, memoryDir);
      return { content: [{ type: 'text', text: JSON.stringify(hits, null, 2) }] };
    }

    if (name === 'ai_kit_memory_add') {
      const entry = addMemory(
        args.type,
        args.topic,
        args.tags || [],
        args.rule,
        Boolean(args.verified),
        memoryDir
      );
      return { content: [{ type: 'text', text: JSON.stringify(entry, null, 2) }] };
    }

    if (name === 'ai_kit_memory_list') {
      const entries = readAllMemories(memoryDir);
      return { content: [{ type: 'text', text: JSON.stringify(entries, null, 2) }] };
    }

    if (name === 'ai_kit_memory_remove') {
      const removed = removeMemory(args.topic, memoryDir);
      return { content: [{ type: 'text', text: JSON.stringify({ removed }, null, 2) }] };
    }

    if (name === 'ai_kit_worktree_add') {
      const repoDir = args.repoDir ? path.resolve(args.repoDir) : process.cwd();
      const info = createTaskWorktree(repoDir, args.taskName);
      return { content: [{ type: 'text', text: JSON.stringify(info, null, 2) }] };
    }

    if (name === 'ai_kit_worktree_remove') {
      const repoDir = args.repoDir ? path.resolve(args.repoDir) : process.cwd();
      cleanupTaskWorktree(repoDir, args.worktreeDir, args.branch || '');
      return { content: [{ type: 'text', text: JSON.stringify({ removed: args.worktreeDir }, null, 2) }] };
    }

    if (name === 'ai_kit_help') {
      const helpLang = args.lang || (displayLang === 'en' ? 'en' : 'zh');
      const file = helpLang === 'en' ? 'README.md' : 'README.zh-CN.md';
      return { content: [{ type: 'text', text: readPackageFile(file) }] };
    }

    if (name === 'ai_kit_parallel_run') {
      const state = await startParallelRun({
        repoDir: args.repoDir || process.cwd(),
        tasks: args.tasks || [],
        runner: args.runner || 'auto',
        wait: Boolean(args.wait),
        skipPermissions: Boolean(args.skipPermissions)
      });
      return { content: [{ type: 'text', text: JSON.stringify(state, null, 2) }] };
    }

    if (name === 'ai_kit_parallel_status') {
      const state = getParallelRunStatus(args.runId);
      return { content: [{ type: 'text', text: JSON.stringify(state, null, 2) }] };
    }

    if (name === 'ai_kit_parallel_merge') {
      const res = mergeParallelRun(args.runId, { cleanup: args.cleanup !== false });
      return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
    }

    throw new Error(`Unknown tool: ${name}`);
  }

  return async function handleMessage(msg) {
    if (!msg || typeof msg !== 'object') {
      return null;
    }

    const { id, method, params = {} } = msg;
    const isNotification = id === undefined || id === null;

    if (isNotification) {
      return null;
    }

    try {
      if (method === 'initialize') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: params.protocolVersion || SUPPORTED_PROTOCOL_VERSION,
            capabilities: {
              tools: {},
              resources: {},
              prompts: {}
            },
            serverInfo: {
              name: 'ai-kit',
              version: '1.0.0'
            }
          }
        };
      }

      if (method === 'ping') {
        return { jsonrpc: '2.0', id, result: {} };
      }

      if (method === 'tools/list') {
        return { jsonrpc: '2.0', id, result: { tools: localizeTools(displayLang) } };
      }

      if (method === 'tools/call') {
        try {
          const result = await handleToolCall(params.name, params.arguments || {});
          return { jsonrpc: '2.0', id, result };
        } catch (err) {
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: `Error: ${err.message}` }],
              isError: true
            }
          };
        }
      }

      if (method === 'resources/list') {
        return {
          jsonrpc: '2.0',
          id,
          result: { resources: localizeResources(displayLang) }
        };
      }

      if (method === 'resources/read') {
        const res = RESOURCE_DEFS.find(r => r.uri === params.uri);
        if (!res) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: `Resource not found: ${params.uri}` }
          };
        }
        return {
          jsonrpc: '2.0',
          id,
          result: {
            contents: [{ uri: res.uri, mimeType: res.mimeType, text: readPackageFile(res.file) }]
          }
        };
      }

      if (method === 'prompts/list') {
        return { jsonrpc: '2.0', id, result: { prompts: localizePrompts(displayLang) } };
      }

      if (method === 'prompts/get') {
        const pArgs = params.arguments || {};
        let text = '';
        if (params.name === 'init-project') {
          const mode = pArgs.mode || 'standard';
          text = `Call the MCP tool \`ai_kit_init\` with mode="${mode}" for the current project directory, then summarize the generated files and ask what task to start.`;
        } else if (params.name === 'red-blue-audit') {
          text = `Follow AGENTS.md and docs/blueprints/fullstack-core.md to run a Red-Blue adversarial audit on: ${pArgs.target || 'the target module'}. Write exploit/edge-case tests first (Red Team), then fix verified issues and keep regression tests (Blue Team).`;
        } else if (params.name === 'parallel-worktree') {
          text = `Call the MCP tool \`ai_kit_worktree_add\` with taskName="${pArgs.taskName || 'feature-task'}" and provide a ready-to-paste starter prompt for the new worktree window.`;
        } else if (params.name === 'parallel-run') {
          text = `Split the following requirements into independent, non-overlapping tasks (each with a kebab-case \`name\` and clear \`prompt\`), then call \`ai_kit_parallel_run\` to launch isolated concurrent worker processes:\n\n${pArgs.requirements || ''}\n\nAfter launching, report the runId, branches, and log paths, and use \`ai_kit_parallel_status\` / \`ai_kit_parallel_merge\` to track and merge upon completion.`;
        } else {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: `Prompt not found: ${params.name}` }
          };
        }
        return {
          jsonrpc: '2.0',
          id,
          result: {
            messages: [{ role: 'user', content: { type: 'text', text } }]
          }
        };
      }

      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` }
      };
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32603, message: err.message }
      };
    }
  };
}

/**
 * Start the stdio MCP server over stdin/stdout (newline-delimited JSON-RPC 2.0).
 */
export function startMcpStdioServer(options = {}) {
  const handleMessage = createMcpHandler(options);
  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity
  });

  rl.on('line', async line => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: `Parse error: ${err.message}` }
        }) + '\n'
      );
      return;
    }

    const response = await handleMessage(parsed);
    if (response) {
      process.stdout.write(JSON.stringify(response) + '\n');
    }
  });

  return rl;
}
