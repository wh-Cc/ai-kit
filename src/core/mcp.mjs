import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { addMemory, queryMemory, readAllMemories, removeMemory } from './memory.mjs';
import { createTaskWorktree, cleanupTaskWorktree } from './worktree.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const SUPPORTED_PROTOCOL_VERSION = '2024-11-05';

function readPackageFile(relPath) {
  const fullPath = path.join(ROOT_DIR, relPath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Resource file not found: ${relPath}`);
  }
  return fs.readFileSync(fullPath, 'utf8');
}

const TOOLS = [
  {
    name: 'ai_kit_init',
    description:
      'Initialize AI-Kit engineering harness (AGENTS.md, CLAUDE.md, docs/blueprints/fullstack-core.md, docs/plans/queue.md) in a target project directory.',
    inputSchema: {
      type: 'object',
      properties: {
        projectDir: {
          type: 'string',
          description: 'Absolute path to the target project directory (defaults to current working directory).'
        },
        mode: {
          type: 'string',
          enum: ['standard', 'autopilot'],
          description: 'Execution mode: standard (confirm major changes) or autopilot (end-to-end execution).'
        }
      }
    }
  },
  {
    name: 'ai_kit_memory_query',
    description:
      'Query personal private memories (~/.ai-kit/memory/) using keyword and synonym matching.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search keywords or problem description.' },
        limit: { type: 'number', description: 'Maximum number of matched entries (default 8).' }
      },
      required: ['query']
    }
  },
  {
    name: 'ai_kit_memory_add',
    description:
      'Save a verified rule into personal private memory (~/.ai-kit/memory/). Enforces pollution gate: verified must be true.',
    inputSchema: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ['pitfall', 'domain', 'style'], description: 'Memory store category.' },
        topic: { type: 'string', description: 'Unique kebab-case topic identifier.' },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: 'Keywords/tags for retrieval.'
        },
        rule: { type: 'string', description: 'Concise transferable rule (15-240 chars).' },
        verified: { type: 'boolean', description: 'Must be true (verified by tests, Red-Blue audit, or user approval).' }
      },
      required: ['type', 'topic', 'rule', 'verified']
    }
  },
  {
    name: 'ai_kit_memory_list',
    description: 'List all entries in personal private memory (~/.ai-kit/memory/).',
    inputSchema: {
      type: 'object',
      properties: {}
    }
  },
  {
    name: 'ai_kit_memory_remove',
    description: 'Remove personal private memory entries matching a topic.',
    inputSchema: {
      type: 'object',
      properties: {
        topic: { type: 'string', description: 'Exact topic identifier to remove.' }
      },
      required: ['topic']
    }
  },
  {
    name: 'ai_kit_worktree_add',
    description:
      'Create an isolated git worktree and a scoped task card (docs/plans/<task>.md) for parallel development.',
    inputSchema: {
      type: 'object',
      properties: {
        repoDir: { type: 'string', description: 'Absolute path to the git repository root (defaults to cwd).' },
        taskName: { type: 'string', description: 'Short task name (e.g., billing-service).' }
      },
      required: ['taskName']
    }
  },
  {
    name: 'ai_kit_worktree_remove',
    description: 'Remove a git worktree and optionally delete its feature branch.',
    inputSchema: {
      type: 'object',
      properties: {
        repoDir: { type: 'string', description: 'Absolute path to the main git repository root (defaults to cwd).' },
        worktreeDir: { type: 'string', description: 'Path to the worktree directory to remove.' },
        branch: { type: 'string', description: 'Optional branch name to delete (e.g., feat/billing-service).' }
      },
      required: ['worktreeDir']
    }
  },
  {
    name: 'ai_kit_help',
    description: 'Return the complete AI-Kit user guide and tool documentation.',
    inputSchema: {
      type: 'object',
      properties: {
        lang: {
          type: 'string',
          enum: ['zh', 'en'],
          description: 'Documentation language: zh (Simplified Chinese) or en (English). Defaults to zh.'
        }
      }
    }
  }
];

const RESOURCES = [
  {
    uri: 'ai-kit://docs/guide-zh',
    name: 'AI-Kit 中文使用指南',
    description: 'AI-Kit 完整中文安装、MCP 工具、斜杠命令与日常工作流说明',
    mimeType: 'text/markdown',
    file: 'README.zh-CN.md'
  },
  {
    uri: 'ai-kit://docs/guide-en',
    name: 'AI-Kit English Guide',
    description: 'Complete English documentation for AI-Kit CLI, MCP server, and workflows',
    mimeType: 'text/markdown',
    file: 'README.md'
  },
  {
    uri: 'ai-kit://rules/global',
    name: 'AI-Kit Global Engineering Protocol',
    description: 'Vendor-neutral engineering & multilingual interaction rules',
    mimeType: 'text/markdown',
    file: 'src/rules/global.md'
  },
  {
    uri: 'ai-kit://blueprints/fullstack-core',
    name: 'Fullstack Core Blueprint',
    description: 'Contract-first, zero-trust auth, atomic mutations, and UI state baseline',
    mimeType: 'text/markdown',
    file: 'src/blueprints/fullstack-core.md'
  }
];

const PROMPTS = [
  {
    name: 'init-project',
    description: 'Initialize AI-Kit engineering harness in the current project',
    arguments: [
      { name: 'mode', description: 'standard or autopilot (default: standard)', required: false }
    ]
  },
  {
    name: 'red-blue-audit',
    description: 'Run Red-Blue adversarial verification on a module or endpoint',
    arguments: [
      { name: 'target', description: 'Target module, API endpoint, or feature', required: true }
    ]
  },
  {
    name: 'parallel-worktree',
    description: 'Spin up an isolated git worktree and task card for parallel work',
    arguments: [
      { name: 'taskName', description: 'Short kebab-case task name', required: true }
    ]
  }
];

/**
 * Create a stateless MCP JSON-RPC request handler for AI-Kit.
 */
export function createMcpHandler({ initProject, memoryDir } = {}) {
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
      const file = args.lang === 'en' ? 'README.md' : 'README.zh-CN.md';
      return { content: [{ type: 'text', text: readPackageFile(file) }] };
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
        return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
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
          result: {
            resources: RESOURCES.map(({ uri, name, description, mimeType }) => ({
              uri,
              name,
              description,
              mimeType
            }))
          }
        };
      }

      if (method === 'resources/read') {
        const res = RESOURCES.find(r => r.uri === params.uri);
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
        return { jsonrpc: '2.0', id, result: { prompts: PROMPTS } };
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
