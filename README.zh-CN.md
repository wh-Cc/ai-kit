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

### 1. 全局安装（规则 + 记忆 + Claude Code 斜杠命令）
在 `ai-kit` 仓库目录执行：
```bash
# 可选：注册全局 `ai-kit` 命令，之后可在任意目录直接运行 ai-kit
npm link

# 安装全局规范与 Claude Code 斜杠命令（standard 模式：重大架构变更前先确认）
node bin/cli.mjs install standard
# 或使用 autopilot 模式（队列任务端到端自动执行，仅关键高风险节点暂停）：
# node bin/cli.mjs install autopilot
```
安装后会自动初始化：
- `~/.ai-kit/`：`AGENTS.md`、`blueprints/fullstack-core.md`、`bin/memory.mjs` 与 `memory/*.jsonl`
- `~/.claude/commands/`：Claude Code 全局斜杠命令（`/ai-kit-init`、`/ai-kit-redblue`、`/ai-kit-wt`、`/ai-kit-mem`）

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

## 日常使用（Claude Code 斜杠命令 & 自然语言）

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
