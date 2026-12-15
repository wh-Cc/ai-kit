# AI-Kit

English | [简体中文](README.zh-CN.md)

A zero-dependency engineering harness for solo developers and small teams: **unlock peak AI capability with high-signal `.md` context, while enforcing strict engineering boundaries.**

## What Makes It AI-Friendly

1. **High-Signal Project Map (`docs/project-map.md`)**  
   Auto-detects tech stack, build/test commands, module responsibilities, and core data flows so any fresh AI session grasps the codebase in seconds.
2. **Living Docs That Evolve Automatically**  
   As milestones complete or contracts change, the AI updates `docs/project-map.md` and `docs/plans/queue.md` automatically—no stale templates.
3. **Hard Boundary Control & Anti-Hallucination**  
   Enforces module boundaries, contract-first alignment, server-side zero-trust auth/IDOR checks, and atomic concurrency mutations. Never guesses field names or weakens tests to pass.
4. **Long-Context Drift Prevention (`docs/plans/queue.md`)**  
   Breaks work into verifiable `- [ ]` tasks with exact handoff checkpoints so any new window can resume seamlessly.
5. **Scoped Private Memory & Red-Blue Verification**  
   `~/.ai-kit/memory/` retrieves up to 8 relevant verified rules per task without bloating context; Red-Blue audits turn exploit/edge cases into permanent regression guards.

---

## 2-Step Quick Start

### 1. One-Command Install & MCP Registration
```bash
node bin/cli.mjs install standard --lang en
# Switch MCP display language anytime: ai-kit lang zh | en | bilingual
```
Installs global protocol (`~/.ai-kit/`), Claude Code slash commands, and auto-registers the MCP server in **Antigravity**, **Claude Code**, and **Codex CLI**.

### 2. Use the 3 Core Workflows in Antigravity
Type `/mcp:ai-kit:` after refreshing MCP:
- **`init-project` (Core)**: Scans the codebase and generates/evolves `AGENTS.md`, `docs/project-map.md`, `docs/blueprints/fullstack-core.md`, and `docs/plans/queue.md` (with polyrepo sub-repo detection).
- **`red-blue-audit`**: Runs adversarial Red-Blue security & concurrency checks on critical modules.
- **`parallel-run`**: Uses Antigravity's built-in concurrent subagents to build multiple modules in parallel and integrate them.

---

## CLI Reference (Optional)
```bash
ai-kit init [dir] [standard|autopilot] [--git-exclude]
ai-kit lang zh|en|bilingual
npm test
```

## License
MIT
