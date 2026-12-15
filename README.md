# AI-Kit

English | [简体中文](README.zh-CN.md)

A zero-dependency, vendor-neutral engineering harness for solo developers and small teams.

## Why AI-Kit
- **Zero-Friction Natural Language Control**: Work through `AGENTS.md` / `CLAUDE.md` and `docs/plans/queue.md` without memorizing CLI flags.
- **Multilingual Auto-Adaptation**: Automatically communicates and reports progress in the exact language the user writes in.
- **Fullstack Core Blueprint**: Enforces contract-first alignment, server-side zero-trust authorization/IDOR checks, atomic balance/concurrency mutations, and complete UI states.
- **Dual-Layer Memory (`~/.ai-kit/memory/`)**: Keeps personal private memories (`pitfalls.jsonl`, `domain.jsonl`, `style.jsonl`) locally with synonym expansion and a strict pollution gate (verified entries only).
- **Red-Blue Verification & Worktree Orchestration**: Separates adversarial exploit/edge-case test writing from fixes, and isolates parallel tasks with `git worktree`.

## Quick Start

### 1. One-Command Install & MCP Registration
Run a single command inside the `ai-kit` directory:
```bash
node bin/cli.mjs install standard --lang en
# Modes: standard | autopilot
# Display languages for MCP tools/docs: --lang zh | --lang en | --lang bilingual
```
Switch MCP display language anytime (takes effect after restarting your AI client):
```bash
ai-kit lang en
ai-kit lang zh
ai-kit lang bilingual
```
This single command automatically:
- Initializes `~/.ai-kit/` (`AGENTS.md`, `blueprints/fullstack-core.md`, `bin/memory.mjs`, and `memory/*.jsonl`)
- Installs global Claude Code slash commands (`~/.claude/commands/`): `/ai-kit-init`, `/ai-kit-redblue`, `/ai-kit-wt`, `/ai-kit-mem`
- **Registers `ai-kit` as an MCP server** in detected local AI clients (`~/.claude.json`, `~/.gemini/antigravity/mcp_config.json`, `~/.codex/config.toml`)

> You can also run `node bin/cli.mjs register-mcp` to re-register MCP clients only.

### 2. Initialize Inside Your Project
**Option A — In Claude Code (recommended, zero typing):**
Open any project in Claude Code and run:
```text
/ai-kit-init
```
Or specify a mode: `/ai-kit-init autopilot`.

**Option B — In Terminal:**
```bash
cd /path/to/your/fullstack-project
ai-kit init
# Or without npm link: node /path/to/ai-kit/bin/cli.mjs init
```
Generated project files:
- `AGENTS.md` & `CLAUDE.md`: Engineering protocol compatible with Claude Code, Cursor, Windsurf, Codex CLI, and other coding agents
- `docs/project-map.md`: Living AI-friendly context & boundary map (tech stack, commands, module boundaries, guardrails)
- `docs/blueprints/fullstack-core.md`: Fullstack architecture & security baseline
- `docs/plans/queue.md`: Task queue to prevent long-context drift

### 3. Run Built-in Tests
```bash
node --test tests/*.test.mjs
```

## MCP Server Capabilities

Once registered, any MCP-compatible client (Claude Code, Codex CLI, Antigravity, etc.) can directly use:
- **Tools**: `ai_kit_init`, `ai_kit_help`, `ai_kit_memory_query`, `ai_kit_memory_add`, `ai_kit_memory_list`, `ai_kit_memory_remove`, `ai_kit_worktree_add`, `ai_kit_worktree_remove`
- **Resources**: `ai-kit://docs/guide-zh`, `ai-kit://docs/guide-en`, `ai-kit://rules/global`, `ai-kit://blueprints/fullstack-core`
- **Prompts**: `init-project`, `red-blue-audit`, `parallel-run`

## Daily Usage in Your Coding Agent / IDE

1. **Build a Fullstack Feature**
   > "Follow `docs/blueprints/fullstack-core.md` to implement workspace permissions and atomic credit deduction: lock the API contract first, break tasks into `docs/plans/queue.md`, and execute step by step."

2. **Run Red-Blue Adversarial Verification**
   > "Run a Red-Blue audit on the credit deduction and workspace endpoints—test IDOR/privilege escalation, concurrent duplicate deductions, and invalid state jumps, then keep exploit tests as permanent regression guards."

3. **Manage Personal Private Memory**
   > "Query my pitfalls for concurrency and auth" or "Save this verified atomic deduction rule into my private memory."

## CLI Reference (Optional)
```bash
# Memory management
node ~/.ai-kit/bin/memory.mjs list
node ~/.ai-kit/bin/memory.mjs query "balance race condition"
node ~/.ai-kit/bin/memory.mjs add pitfall atomic-credit "billing,concurrency" "Use atomic conditional updates and idempotency keys." --verified
node ~/.ai-kit/bin/memory.mjs remove atomic-credit

# Parallel git worktree management
node bin/cli.mjs wt add billing-service
node bin/cli.mjs wt remove ../<repo>-wt-billing-service feat/billing-service
```

## Project Structure
```text
ai-kit/
├── bin/cli.mjs                        # Global install, project init, memory & worktree CLI
├── src/
│   ├── rules/global.md                # Vendor-neutral engineering & multilingual protocol
│   ├── blueprints/fullstack-core.md   # Contract-first & zero-trust fullstack blueprint
│   └── core/
│       ├── memory.mjs                 # Three-store JSONL memory engine with pollution gate
│       └── worktree.mjs               # Isolated git worktree & task card manager
└── tests/ai-kit.test.mjs              # Built-in Node.js test suite
```

## License
MIT
