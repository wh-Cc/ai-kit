# AI-Kit

[English](README.md) | 简体中文

面向独立开发者与小团队的零依赖 AI 编程工程底座：**用高信噪比 `.md` 上下文发挥 AI 最大能力，用硬性边界控制守住工程底线。**

## 为什么它对 AI 极度友好？

1. **高信噪比项目地图（`docs/project-map.md`）**  
   自动扫描技术栈、构建/测试命令、目录职责与核心数据流，让任何新会话几秒内看懂全局，不盲人摸象。
2. **随项目推进自动演进 `.md`**  
   完成里程碑、新增模块或契约变更时，AI 自动同步更新 `docs/project-map.md` 与 `docs/plans/queue.md`，文档永不过期。
3. **硬性边界控制、查 Bug 闭环与数据库回滚保护**  
   明确划清模块禁区、先定位再局部读代码、先复现再追根因；任何数据库 Schema/批量数据变更必须附带可执行回滚/还原脚本，严禁不可逆破坏性操作。
4. **防长对话漂移（`docs/plans/queue.md`）**  
   任务自动拆解为可验证的 `- [ ]` 清单并实时记录卡点与入口，长对话或跨窗口随时无缝接力。
5. **跨项目私有记忆 + 红蓝兜底**  
   `~/.ai-kit/memory/` 按关键词按需检索（最多 8 条不撑爆上下文），且仅保存经验证的规则；核心模块可用红蓝对抗先写攻击测试再修复。

---

## 2 步极简上手

### 1. 一键安装与注册 MCP 服务
```bash
node bin/cli.mjs install standard --lang zh
# 随时切换 MCP 展示语言：ai-kit lang zh | en | bilingual
```
自动完成全局规则安装（`~/.ai-kit/`）、Claude Code 斜杠命令，并自动注册到 **Antigravity**、**Claude Code**、**Codex CLI**。

### 2. 在 Antigravity 中使用 3 个核心工作流
刷新 MCP 服务后，输入 `/mcp:ai-kit:` 即可调用：
- **`init-project`（核心）**：自动扫描项目、生成并持续维护 `AGENTS.md`、`docs/project-map.md`、`docs/blueprints/fullstack-core.md` 与 `docs/plans/queue.md`（自动识别多子仓库工作区）。
- **`red-blue-audit`**：对鉴权、扣款、状态机等核心模块做红蓝对抗边界与并发测试。
- **`parallel-run`**：用 Antigravity 自带并发子代理同时开发多个模块并自动整合。

---

## 常用 CLI（可选）
```bash
ai-kit init [dir] [standard|autopilot] [--git-exclude]  # 初始化项目（支持多子仓库本地排除）
ai-kit lang zh|en|bilingual                             # 切换 MCP 说明语言
npm test                                                # 运行内置测试
```

## 开源协议
MIT
