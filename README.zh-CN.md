# AI-Kit

[English](README.md) | 简体中文

面向独立开发者与小团队的零依赖、跨工具 AI 编程工程规范与辅助工具集。

## 核心特性
- **零门槛自然语言与斜杠命令**：通过 `AGENTS.md` / `CLAUDE.md`、`docs/plans/queue.md` 以及 Claude Code 全局斜杠命令（`/ai-kit-init` 等）直接驱动，无需记忆复杂参数。
- **多语言自动适配**：AI 助手会自动使用你提问时的语言进行沟通、澄清和汇报进度。
- **全栈核心蓝图（Fullstack Core）**：强制接口契约优先、服务端零信任鉴权/防越权（IDOR）、余额/库存并发原子更新以及完整的 UI 状态处理。
- **双层记忆系统（`~/.ai-kit/memory/`）**：本地跨项目沉淀个人私有记忆（`pitfalls.jsonl`、`domain.jsonl`、`style.jsonl`），支持同义词扩展检索与严格防污染门禁（仅允许写入已验证规则）。
- **红蓝对抗验证与 Worktree 并行开发**：将边界/漏洞攻击测试（Red）与修复回归（Blue）分离，并通过 `git worktree` 隔离多任务并行开发。

## 快速开始

### 1. 一键安装与注册 MCP 服务
在 `ai-kit` 仓库目录执行**一条命令**即可完成全部配置：
```bash
node bin/cli.mjs install standard --lang zh
# 可选模式：standard | autopilot
# 可选展示语言：--lang zh（中文，默认）| --lang en（英文）| --lang bilingual（中英双语）
```
安装后也可随时切换 MCP 工具说明的展示语言（重启 AI 客户端生效）：
```bash
ai-kit lang zh         # 中文展示
ai-kit lang en         # 英文展示
ai-kit lang bilingual  # 中英双语展示
```
这一条命令会自动完成：
- 初始化 `~/.ai-kit/`：`AGENTS.md`、`blueprints/fullstack-core.md`、`bin/memory.mjs` 与 `memory/*.jsonl`
- 安装 Claude Code 全局斜杠命令（`~/.claude/commands/`）：`/ai-kit-init`、`/ai-kit-redblue`、`/ai-kit-wt`、`/ai-kit-mem`
- **自动注册 `ai-kit` 为 MCP 服务**到本机已安装的 AI 客户端（如 Claude Code `~/.claude.json`、Antigravity `~/.gemini/antigravity/mcp_config.json`、Codex CLI `~/.codex/config.toml`）

> 若仅需单独重新注册 MCP 服务，可运行：`node bin/cli.mjs register-mcp`。
> 若希望在终端任意目录直接敲 `ai-kit`，可执行一次 `sudo npm link`（或自行加入 PATH）。

### 2. 在目标项目中初始化

**方式 A：在 Claude Code 中直接用斜杠命令（推荐）**
打开任意新项目后，在 Claude Code 对话框中直接输入：
```text
/ai-kit-init
```
如需指定模式，可输入 `/ai-kit-init autopilot`。

**方式 B：在终端中运行**
```bash
cd /path/to/your/fullstack-project
ai-kit init
# 若未执行 npm link，可运行：node /path/to/ai-kit/bin/cli.mjs init
```

初始化会在项目内生成：
- `AGENTS.md` 与 `CLAUDE.md`：兼容 Claude Code、Cursor、Windsurf、Codex CLI 等编程助手的工程协议
- `docs/blueprints/fullstack-core.md`：全栈架构与安全基线
- `docs/plans/queue.md`：防上下文漂移的任务队列

### 3. 运行自带测试
```bash
npm test
# 或 node --test tests/*.test.mjs
```

## MCP 服务能力说明

注册为 MCP 服务后，AI 助手（Claude Code / Codex / Antigravity 等）可直接调用以下能力，无需你记忆任何 CLI 命令：

### MCP Tools（工具）
- `ai_kit_init`：在当前项目初始化 `AGENTS.md`、`CLAUDE.md`、`docs/blueprints/fullstack-core.md` 与 `docs/plans/queue.md`
- `ai_kit_help`：随时查看 AI-Kit 完整使用说明文档（支持 `zh` / `en`）
- `ai_kit_memory_query` / `ai_kit_memory_list` / `ai_kit_memory_add` / `ai_kit_memory_remove`：读写与检索 `~/.ai-kit/memory/` 个人私有记忆（强制防污染门禁）
- `ai_kit_worktree_add` / `ai_kit_worktree_remove`：创建与清理并行开发 `git worktree` 及任务卡
- `ai_kit_parallel_run` / `ai_kit_parallel_status` / `ai_kit_parallel_merge`：**全自动多进程并行开发**——自动建隔离 worktree、并发拉起多个无头 AI 子进程（`claude` / `codex`）同时开发、实时查状态与日志、并在完成后自动合并分支与清理 worktree

### MCP Resources（内置文档与规范）
- `ai-kit://docs/guide-zh`（中文使用指南）
- `ai-kit://docs/guide-en`（英文使用指南）
- `ai-kit://rules/global`（全局工程协议）
- `ai-kit://blueprints/fullstack-core`（全栈核心蓝图）

### MCP Prompts（快捷工作流）
- `init-project`、`red-blue-audit`、`parallel-worktree`、`parallel-run`（全自动多进程并行开发）

## 日常使用（自然语言 & 斜杠命令）

- **`/ai-kit-init [standard|autopilot]`**：在当前项目一键初始化 AI-Kit 文件结构。
- **`/ai-kit-redblue <模块或接口>`**：启动红蓝对抗审计——先针对越权/IDOR、恶意参数、并发重复提交、非法状态跳转编写攻击测试，再修复并永久保留回归测试。
- **`/ai-kit-wt <任务名>`**：一键创建隔离的 `git worktree` 与任务卡 `docs/plans/<task>.md`，并生成可直接粘贴到新窗口的启动提示词。
- **`/ai-kit-mem <query|list|add|remove ...>`**：查询、列出或沉淀经验证的个人私有记忆。

你也可以直接用自然语言与 AI 助手沟通：
> 「按 `docs/blueprints/fullstack-core.md` 实现工作区权限与积分原子扣减：先锁接口契约，拆解任务到 `docs/plans/queue.md` 并逐步执行。」

## CLI 命令参考（可选）
```bash
# 记忆管理
ai-kit memory list
ai-kit memory query "balance race condition"
ai-kit memory add pitfall atomic-credit "billing,concurrency" "Use atomic conditional updates and idempotency keys." --verified
ai-kit memory remove atomic-credit

# 并行 git worktree 管理
ai-kit wt add billing-service
ai-kit wt remove ../<repo>-wt-billing-service feat/billing-service
```

## 项目结构
```text
ai-kit/
├── bin/cli.mjs                        # 全局安装（含斜杠命令）、项目初始化、记忆与 worktree CLI
├── src/
│   ├── rules/global.md                # 跨工具工程协议与多语言交互规范
│   ├── blueprints/fullstack-core.md   # 契约优先与零信任全栈蓝图
│   └── core/
│       ├── memory.mjs                 # 带防污染门禁的三库 JSONL 记忆引擎
│       └── worktree.mjs               # 隔离 git worktree 与任务卡管理
└── tests/ai-kit.test.mjs              # Node.js 内置测试套件
```

## 开源协议
MIT
