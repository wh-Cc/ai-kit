# AI-Kit

[English](README.md) | 简体中文

零依赖的 AI 编程工程底座：**围绕 Agent 内置工具特性设计，自动感知项目深度与广度，生成原子级、高信噪比的 `.md` 上下文，让 AI 发挥最大能力并守住工程边界。**

---

## 为什么它对 AI 极度友好？

1. **贴合 Agent 内置工具特性**
   - **为搜索与局部读取优化**：强制 `Locate-Before-Read`（先符号检索、再 ≤150 行局部读取）与单文件行数上限（`project-map.md` ≤180 行、`queue.md` ≤100 行），避免大文件撑爆上下文。
   - **为并发子代理与测试工具优化**：`parallel-run` 直接驱动 Antigravity 原生并发子代理在隔离工作区并行开发；Bug 排查强制“先复现测试 -> 追根因 -> 留回归”。
   - **产出 Agent 友好型代码**：推动职责单一、契约先行、结构清晰的模块化代码，方便后续会话精准检索与单测验证。
2. **可感知项目深度与广度，自动生成原子级说明**
   - **广度感知**：自动识别单仓库或多子仓库工作区（Polyrepo），默认 `root-only` 无污染策略保持子仓库 Git 干净；支持锚点无损合并与存量规范发现（`rules/`、`aiDoc/` 等）。
   - **深度感知**：轻量探测技术栈（Spring Boot/RuoYi、DM8、Vue 3 等）生成自适应蓝图与 **TL;DR 摘要 + 问题定位索引表**，并可用 `ai_kit_check` 一键体检防漂移。
3. **硬性边界与数据库变更保护**
   - 严禁修改已执行的历史 migration；每次 Schema 或批量数据变更必须附带**可执行回滚脚本（Down SQL / 备份方案）**，无确认禁止破坏性 DDL/DML。
4. **一次初始化，后续全自动生效（`standard` / `autopilot` 双模式）**
   - 单项目只需执行一次 `init`，后续所有新对话自动读取上下文并随开发进度持续更新 `.md` 文档；支持日常确认（`standard`）或全自动推进队列（`autopilot`），遇到删库、生产发布等高危操作强制暂停确认。

---

## 极简安装流程

### 方式一：一键安装并自动注册本地 MCP
```bash
git clone https://github.com/wh-Cc/ai-kit.git && cd ai-kit
node bin/cli.mjs install standard --lang zh
# 随时切换 MCP 展示语言：ai-kit lang zh | en | bilingual
```
自动完成全局规则（`~/.ai-kit/`）、Claude Code 斜杠命令，并自动注册 MCP 到 **Antigravity**、**Claude Code**、**Codex CLI**。

### 方式二：通过 Magpie MCP 同步到各 Agent
如果你使用 **Magpie** 统一管理 MCP 服务，可直接将 `ai-kit` 加入 Magpie 的 MCP 配置中，一键同步分发到各 Agent 共用：
```json
{
  "ai-kit": {
    "command": "node",
    "args": ["/你的路径/ai-kit/bin/cli.mjs", "mcp"]
  }
}
```

---

## `init` 工作流程（核心）

在 Antigravity 中输入 **`/mcp:ai-kit:init-project`**（或终端执行 `ai-kit init`），AI 会按以下闭环工作：

1. **最小上下文探测**：仅扫描目录树、构建配置（`package.json` / `pom.xml` / `go.mod` / `pyproject.toml`）、多子仓库及入口前 ~80 行，不盲读大文件。
2. **生成原子级 Agent 上下文文件**：
   - `AGENTS.md` / `CLAUDE.md`：工程协议、查代码与 Bug 根因排查 SOP、数据库回滚保护
   - `docs/project-map.md`：TL;DR 摘要 + 问题定位索引表 + 模块职责与硬性边界（≤180 行）
   - `docs/blueprints/fullstack-core.md`：契约优先与服务端零信任安全基线
   - `docs/plans/queue.md`：可验证的原子任务队列（≤100 行）
3. **随项目推进持续演进**：每完成里程碑或接口/结构变更，自动同步更新 `docs/project-map.md` 与 `docs/plans/queue.md`（无损保留原有 Mermaid 架构图与业务规则）。

---

## 3 个核心工作流（Antigravity `/mcp:ai-kit:`）
- **`init-project`**：智能扫描项目深度与广度，生成并持续维护原子级 AI 上下文与边界文档。
- **`red-blue-audit`**：对鉴权、扣款、状态机等核心模块做红蓝对抗边界与并发测试。
- **`parallel-run`**：用 Antigravity 自带并发子代理同时开发多个模块并自动整合。

## 开源协议
MIT
