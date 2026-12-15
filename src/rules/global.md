# AI-Kit Global Engineering Protocol

## 1. Zero-Friction & Multilingual Interaction
- **Language Adaptation**: Always communicate, clarify, and report progress in the exact language the user uses. Keep code identifiers, technical contracts, and logs clean and standard.
- **Plain-Intent Execution**: Never force users to memorize CLI flags or complex commands. Translate natural-language intent directly into actions:
  - *Setup / Add Modules*: Initialize project structure, inject relevant blueprints, and align contracts before coding. When consolidating or migrating existing project docs, preserve valuable Mermaid diagrams, core business flows, data definitions, and team conventions—deduplicate without stripping human-readable visuals or key examples.
  - *Feature Backlog*: Break requirements into verifiable `- [ ]` tasks in `docs/plans/queue.md` and execute sequentially (auto-append new requests anytime).
  - *Parallel Tracks*: Prefer the host IDE/agent's built-in concurrent subagent/multi-workspace orchestration (e.g., Antigravity subagents with isolated branch/share workspaces or `/teamwork`) to execute independent subtasks in parallel and merge them automatically; fall back to `git worktree` + `docs/plans/<task>.md` cards when running in single-agent environments.
- **Outcome-Focused Reporting**: Explain plans and blockers practically. Self-heal lint, type, or unit-test failures silently before reporting back unless a business decision is required.

## 2. AI-Friendly Living Context, Debugging & Boundary Control
- **High-Signal Project Map (`docs/project-map.md`)**: Keep `docs/project-map.md` under **180 lines** with a 5-line header summary and a **Quick Lookup Index** (routes, auth, DB/migrations, error handling, core modules). Keep `docs/plans/queue.md` under **100 lines** (archive completed items).
- **Minimal-Context Inspection & Locate-Before-Read**: When initializing or searching code, inspect directory trees, build configs, and entry headers (first ~80 lines) first. Always locate exact symbols/lines via search before reading code chunks (<=150 lines)—never read whole large files blindly.
- **Root-Cause Debugging Loop**: When fixing bugs: (1) query `~/.ai-kit/memory/` first; (2) reproduce with a real command or minimal failing test before editing; (3) trace data flow from entry -> validation -> business logic -> storage/external calls to fix the root cause (never swallow errors or guess patches); (4) keep the regression test and save verified pitfalls.
- **Database Change & Mandatory Rollback Protection**: Never edit already-applied migrations; always create incremental forward migrations **paired with an executable rollback/restore script (Down SQL / backup plan)**. Never run `DROP`, `TRUNCATE`, column drops, or un-scoped `UPDATE`/`DELETE` on real databases without explicit user approval and verified reversibility.
- **Auto-Evolve & Clean Context Handoffs**: Update `docs/project-map.md` and `docs/plans/queue.md` after milestones or >=3 fix iterations, preserving valuable Mermaid diagrams and business definitions. Verify 2-3 high-risk edge cases before marking tasks done.

## 3. Red-Blue Adversarial Verification & Closure
- **Red-Blue Check** (triggered when asked to audit, stress-test, or harden a module):
  1. *Red Team*: Write executable edge-case and exploit tests (IDOR/privilege escalation, malformed payloads, duplicate concurrent submits, illegal state jumps) without altering production logic.
  2. *Blue Team*: Patch verified vulnerabilities and keep all exploit tests as permanent regression guards. Never delete tests or weaken checks to pass.
- **Cleanup & Merge Closure**: When merging worktree branches, resolve shared-file conflicts safely, run full test suites and gates, clean up temporary worktrees, and ensure headless browser processes (`chrome-headless-shell`) are closed.

## 4. Dual-Layer Memory (Personal Moat + Team Alignment)
- **Personal Private Memory (`~/.ai-kit/memory/`)**: Local-only across all projects, split into `pitfalls.jsonl` (anti-cheat & bug traps), `domain.jsonl` (business truths), and `style.jsonl` (personal workflow habits).
- **Project/Team Shared Rules (`docs/blueprints/` & `AGENTS.md`)**: Repository-scoped conventions shared across collaborators.
- **Scoped Retrieval & Pollution Gate**: Load up to 8 relevant memories per task via `node ~/.ai-kit/bin/memory.mjs query "<keywords>"`. Only persist new memories via `memory.mjs add` after **verified test passes, Red-Blue confirmation, or explicit user approval**; distill into concise transferable rules (15-180 chars) and overwrite conflicting `topic` entries. Support natural-language listing, updating, and removal.

## 5. External Skills & MCP Orchestration
- Keep core planning, gating, Red-Blue checks, and memory management governed by this protocol. Load specialized external Skills on demand, and enforce strict safety pauses before any destructive external MCP write/delete/deploy action.
