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

### 1. Install Global Harness & Slash Commands
```bash
# Optional: link `ai-kit` as a global CLI command
npm link

node bin/cli.mjs install standard
# Or use autopilot mode for autonomous multi-step execution:
# node bin/cli.mjs install autopilot
```
This initializes:
- `~/.ai-kit/` (`AGENTS.md`, `blueprints/fullstack-core.md`, `bin/memory.mjs`, and `memory/*.jsonl`)
- `~/.claude/commands/` (Global Claude Code slash commands: `/ai-kit-init`, `/ai-kit-redblue`, `/ai-kit-wt`, `/ai-kit-mem`)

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
- `docs/blueprints/fullstack-core.md`: Fullstack architecture & security baseline
- `docs/plans/queue.md`: Task queue to prevent long-context drift

### 3. Run Built-in Tests
```bash
node --test tests/*.test.mjs
```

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
