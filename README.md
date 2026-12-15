# AI-Kit

English | [简体中文](README.zh-CN.md)

A zero-dependency engineering harness designed around **built-in AI agent tool mechanics**: **senses project breadth & depth, generates atomic high-signal `.md` context, and guides agents to produce clean, agent-friendly code within strict boundaries.**

---

## What Makes It AI-Friendly

1. **Optimized for Built-In Agent Tools**
   - **Search & Chunk-Read Friendly**: Enforces `Locate-Before-Read` (symbol search first, ≤150-line chunk reads) and strict doc caps (`docs/project-map.md` ≤180 lines, `docs/plans/queue.md` ≤100 lines).
   - **Subagent & Test-Loop Ready**: `parallel-run` orchestrates Antigravity's native concurrent subagents in isolated workspaces; debugging follows a strict reproduce-first -> trace-root-cause -> regression-guard loop.
   - **Agent-Friendly Code Output**: Enforces single-responsibility modules, contract-first interfaces, and clear entrypoints so future sessions can search and test effortlessly.
2. **Project Breadth & Depth Awareness**
   - **Breadth**: Auto-detects polyrepo workspaces with a clean `root-only` default (plus `pointer-excluded` / `full-sync`), marker-based lossless `AGENTS.md` upgrades, and legacy doc discovery.
   - **Depth**: Detects tech stacks (Spring Boot/RuoYi, DM8, Vue 3, etc.) to render adaptive blueprints and a **TL;DR + Quick Lookup Index**, backed by `ai_kit_check` static health checks.
3. **Hard Boundaries & Database Rollback Protection**
   - Never rewrites applied migrations; every schema/bulk change requires an executable **rollback/restore plan** and explicit approval for destructive DDL/DML.
4. **Init Once, Auto-Run Forever (`standard` / `autopilot` Modes)**
   - Initialize a project once and every future session automatically loads the context and keeps `.md` docs up to date. Supports `standard` (confirm major schema/architecture changes) and `autopilot` (autonomous end-to-end execution, pausing only on destructive/production actions).

---

## Simple Installation

### Option 1: One-Command Local Install & MCP Registration
```bash
git clone https://github.com/wh-Cc/ai-kit.git && cd ai-kit
node bin/cli.mjs install standard --lang en
# Switch MCP display language anytime: ai-kit lang zh | en | bilingual
```
Installs global rules (`~/.ai-kit/`), Claude Code slash commands, and auto-registers MCP in **Antigravity**, **Claude Code**, and **Codex CLI**.

### Option 2: Sync Across Agents via Magpie MCP
If you use **Magpie** to manage MCP servers centrally, add `ai-kit` to Magpie's MCP config to sync it across your agents:
```json
{
  "ai-kit": {
    "command": "node",
    "args": ["/path/to/ai-kit/bin/cli.mjs", "mcp"]
  }
}
```

---

## How `init` Works

Run **`/mcp:ai-kit:init-project`** in Antigravity (or `ai-kit init` in terminal):

1. **Minimal-Context Scan**: Inspects only directory tree, build manifests (`package.json`, `pom.xml`, `go.mod`, `pyproject.toml`), sub-repos, and entry headers (~80 lines).
2. **Generates Atomic Agent Context**:
   - `AGENTS.md` & `CLAUDE.md`: Engineering protocol, debugging SOP, DB rollback guardrails
   - `docs/project-map.md`: TL;DR + Quick Lookup Index + module boundaries (≤180 lines)
   - `docs/blueprints/fullstack-core.md`: Contract-first & zero-trust baseline
   - `docs/plans/queue.md`: Atomic verifiable task queue (≤100 lines)
3. **Auto-Evolves**: Updates `docs/project-map.md` and `docs/plans/queue.md` after milestones while preserving valuable Mermaid diagrams and business rules.

---

## 3 Core Workflows (Antigravity `/mcp:ai-kit:`)
- **`init-project`**: Senses project breadth & depth, generating/evolving atomic AI context and guardrails.
- **`red-blue-audit`**: Runs adversarial Red-Blue security & concurrency tests on critical modules.
- **`parallel-run`**: Uses Antigravity's native concurrent subagents to build multiple modules in parallel and integrate them.

## License
MIT
