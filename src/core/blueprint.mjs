import fs from 'node:fs';
import path from 'node:path';

/**
 * Inspect build manifests across root and sub-repos without scanning source files.
 */
export function detectTechStack(rootDir, subRepoDirs = []) {
  const dirs = [rootDir, ...subRepoDirs];
  const signals = new Set();
  const manifests = [];

  for (const dir of dirs) {
    const pkgPath = path.join(dir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      manifests.push(path.relative(rootDir, pkgPath) || 'package.json');
      signals.add('nodejs');
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        const deps = { ...pkg.dependencies, ...pkg.devDependencies };
        if (deps.vue) signals.add('vue3');
        if (deps.react) signals.add('react');
        if (deps.next) signals.add('nextjs');
        if (deps.vite) signals.add('vite');
        if (deps.typescript) signals.add('typescript');
      } catch {
        // Ignore malformed package.json
      }
    }

    const pomPath = path.join(dir, 'pom.xml');
    if (fs.existsSync(pomPath)) {
      manifests.push(path.relative(rootDir, pomPath) || 'pom.xml');
      signals.add('java');
      const pom = fs.readFileSync(pomPath, 'utf8');
      if (/spring-boot/i.test(pom)) signals.add('spring-boot');
      if (/ruoyi/i.test(pom)) signals.add('ruoyi');
      if (/mybatis/i.test(pom)) signals.add('mybatis');
      if (/dm\.jdbc|DmJdbcDriver|DmDriver|dameng/i.test(pom)) signals.add('dm8');
    }

    for (const [file, tag] of [
      ['build.gradle', 'java'],
      ['go.mod', 'go'],
      ['pyproject.toml', 'python'],
      ['requirements.txt', 'python'],
      ['Cargo.toml', 'rust']
    ]) {
      const full = path.join(dir, file);
      if (fs.existsSync(full)) {
        manifests.push(path.relative(rootDir, full) || file);
        signals.add(tag);
      }
    }
  }

  return {
    stacks: Array.from(signals),
    manifests
  };
}

function buildPaginationRule(stacks, isZh) {
  if (stacks.includes('ruoyi')) {
    return isZh
      ? '- **分页与响应契约（RuoYi 适配）**：严格沿用项目既有分页结构（如 `TableDataInfo`：`rows` / `total` / `code` / `msg`），不得强行改写为 `items/total`。'
      : '- **Pagination & Response Contract (RuoYi)**: Follow the existing `TableDataInfo` shape (`rows`, `total`, `code`, `msg`); do not force `items/total`.';
  }
  if (stacks.includes('spring-boot')) {
    return isZh
      ? '- **分页与响应契约**：优先对齐项目现有分页封装与统一响应包装类（如 `records/total` 或 `rows/total`），禁止擅自变更字段名。'
      : '- **Pagination & Response Contract**: Match the project’s existing response wrapper and pagination fields instead of inventing new keys.';
  }
  return isZh
    ? '- **分页与响应契约**：对齐项目既有分页结构（如未定义，默认统一使用 `items` / `total` / `page` / `pageSize`）。'
    : '- **Pagination & Response Contract**: Align with existing pagination conventions (default to `items`, `total`, `page`, `pageSize` when creating from scratch).';
}

function buildStackSpecificSections(stacks, isZh) {
  const sections = [];

  if (stacks.includes('dm8')) {
    sections.push(
      isZh
        ? `### 达梦 DM8 数据库规范\n- SQL 写法需兼容达梦 DM8 语法（注意保留字转义、大小写敏感策略、分页 \`LIMIT/OFFSET\` 或 \`ROWNUM\` 方言及日期函数）。\n- 严禁在生产/测试库执行未配对回滚脚本的 DDL 变更。`
        : `### Dameng (DM8) Database Rules\n- Ensure SQL syntax, identifier casing, reserved words, and pagination dialect are compatible with DM8.\n- Pair every DDL change with an executable rollback script.`
    );
  }

  if (stacks.includes('vue3')) {
    sections.push(
      isZh
        ? `### Vue 3 前端基线\n- 显式处理 Loading、Empty、Error 与按钮防重复提交状态。\n- 接口字段与字典枚举严格以后端契约和 TypeScript 类型为准，禁止前端硬编码猜测字段。`
        : `### Vue 3 Frontend Baseline\n- Explicitly handle Loading, Empty, Error, and submit-disabled states.\n- Keep API payloads and enums strictly aligned with backend contracts.`
    );
  }

  return sections.length > 0 ? `\n${sections.join('\n\n')}\n` : '';
}

/**
 * Render an adaptive fullstack blueprint tailored to detected stacks and language.
 */
export function renderAdaptiveBlueprint({ stacks = [], lang = 'zh' } = {}) {
  const isZh = lang === 'zh' || lang === 'zh-CN' || lang === 'bilingual';
  const paginationRule = buildPaginationRule(stacks, isZh);
  const extraSections = buildStackSpecificSections(stacks, isZh);
  const stackLabel = stacks.length > 0 ? stacks.join(', ') : 'generic-fullstack';

  if (isZh) {
    return `# 全栈核心工程蓝图（${stackLabel}）

## 1. 契约优先与前后端对齐
- 编码前先对齐请求/响应字段、类型与错误码；严禁猜测字段名。
${paginationRule}

## 2. 服务端零信任与数据一致性
- **服务端强校验**：前端校验仅作交互提示；鉴权、角色权限、租户隔离（防 IDOR 越权）、入参校验与状态机流转必须在服务端强制执行。
- **并发与幂等**：余额、积分、库存及关键状态变更必须使用原子条件更新或数据库事务，关键写接口强制幂等控制。
- **数据库变更与回滚保护**：每次表结构或批量数据变更必须新增增量迁移并附带**可执行回滚/恢复脚本（Down SQL / 备份方案）**；严禁改写已执行的历史迁移或无确认执行破坏性 \`DROP\`/\`TRUNCATE\`/无 \`WHERE\` 批量更新。
- **密钥与安全响应**：禁止在接口响应中泄露密码哈希、密钥或内部异常堆栈；所有环境变量需记录在 \`.env.example\`。
${extraSections}
## 3. 前端状态韧性基线
- 显式处理加载中（Loading）、空态（Empty）、异常（Error）与提交禁用状态，杜绝静默失败。

## 4. 端到端验收清单
- 验证核心链路（鉴权 -> 主写操作 -> 列表查询 -> 越权/IDOR 校验），并清理残留的无头浏览器进程。
`;
  }

  return `# Fullstack Core Blueprint (${stackLabel})

## 1. Contract First & Frontend-Backend Alignment
- Define shared request/response schemas, types, and error codes before implementing code. Never guess field names.
${paginationRule}

## 2. Backend Zero-Trust, Concurrency & Database Guardrails
- **Server-Side Enforcement**: Frontend validation is UX only. Enforce authentication, authorization, tenant isolation (IDOR protection), payload validation, and state machine transitions on the backend.
- **Concurrency & Idempotency**: Use atomic conditional DB updates or transactions for balances, credits, inventory, and status mutations; enforce idempotency keys on critical writes.
- **Database Migrations & Reversibility**: Every schema or bulk data change must use a new incremental migration paired with an executable rollback/restore script (or verified pre-change backup). Never apply irreversible destructive DDL/DML (\`DROP\`, \`TRUNCATE\`, un-scoped \`DELETE\`/\`UPDATE\`) without explicit approval.
- **Safe Secrets & Error Handling**: Never leak password hashes, secrets, or raw internal stack traces in API responses; document required environment variables in \`.env.example\`.
${extraSections}
## 3. Frontend Resilience & UX Baseline
- Explicitly handle Loading, Empty, Error, and submit-disabled states so users never encounter silent failures.

## 4. End-to-End Verification Checklist
- Verify core flows end-to-end (auth -> primary mutation -> list/query -> authorization/IDOR check) and clean up any spawned headless browser processes.
`;
}
