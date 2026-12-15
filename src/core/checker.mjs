import fs from 'node:fs';
import path from 'node:path';

const LINE_LIMITS = [
  { relPath: 'docs/project-map.md', maxLines: 180 },
  { relPath: 'docs/plans/queue.md', maxLines: 100 }
];

const DOC_FILES_TO_CHECK = [
  'AGENTS.md',
  'docs/project-map.md',
  'docs/plans/queue.md',
  'docs/blueprints/fullstack-core.md'
];

const PLACEHOLDER_RE = /<path>|<command>|\bTODO\b/g;
const MD_LINK_RE = /\[[^\]]*\]\(([^)]+)\)/g;

function checkLineLimits(projectDir, warnings) {
  for (const { relPath, maxLines } of LINE_LIMITS) {
    const full = path.join(projectDir, relPath);
    if (!fs.existsSync(full)) continue;
    const lineCount = fs.readFileSync(full, 'utf8').split('\n').length;
    if (lineCount > maxLines) {
      warnings.push({
        type: 'line-limit',
        file: relPath,
        message: `${relPath} has ${lineCount} lines (limit: ${maxLines}). Trim or archive completed items.`
      });
    }
  }
}

function resolveLinkTarget(projectDir, docRelPath, rawTarget) {
  const clean = rawTarget.split('#')[0].trim();
  if (!clean || /^https?:\/\//i.test(clean) || /^mailto:/i.test(clean) || clean.startsWith('#') || /<[^>]+>/.test(clean)) {
    return null;
  }
  if (clean.startsWith('file://')) {
    return clean.slice('file://'.length);
  }
  return path.resolve(path.dirname(path.join(projectDir, docRelPath)), clean);
}

function checkLinksAndPlaceholders(projectDir, checkedFiles, errors, warnings) {
  for (const relPath of DOC_FILES_TO_CHECK) {
    const full = path.join(projectDir, relPath);
    if (!fs.existsSync(full)) continue;
    checkedFiles.push(relPath);
    const content = fs.readFileSync(full, 'utf8');
    const lines = content.split('\n');

    lines.forEach((line, idx) => {
      const lineNo = idx + 1;
      for (const match of line.matchAll(MD_LINK_RE)) {
        const target = resolveLinkTarget(projectDir, relPath, match[1]);
        if (target && !fs.existsSync(target)) {
          errors.push({
            type: 'broken-link',
            file: relPath,
            line: lineNo,
            target: match[1],
            message: `Broken link "${match[1]}" in ${relPath}:${lineNo}`
          });
        }
      }

      if (relPath === 'docs/project-map.md' || relPath === 'docs/plans/queue.md') {
        const matches = line.match(PLACEHOLDER_RE);
        if (matches) {
          warnings.push({
            type: 'placeholder',
            file: relPath,
            line: lineNo,
            tokens: [...new Set(matches)],
            message: `Unfilled placeholder (${matches.join(', ')}) in ${relPath}:${lineNo}`
          });
        }
      }
    });
  }
}

function checkPolyrepoPollution(projectDir, warnings) {
  if (fs.existsSync(path.join(projectDir, '.git'))) return;
  const entries = fs.readdirSync(projectDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const subDir = path.join(projectDir, entry.name);
    if (!fs.existsSync(path.join(subDir, '.git'))) continue;

    const excludePath = path.join(subDir, '.git', 'info', 'exclude');
    const excluded = fs.existsSync(excludePath)
      ? new Set(fs.readFileSync(excludePath, 'utf8').split('\n').map(l => l.trim()))
      : new Set();

    for (const rel of ['AGENTS.md', 'CLAUDE.md', 'docs']) {
      if (fs.existsSync(path.join(subDir, rel)) && !excluded.has(rel)) {
        warnings.push({
          type: 'subrepo-pollution',
          file: `${entry.name}/${rel}`,
          message: `Sub-repo "${entry.name}" contains "${rel}" not listed in .git/info/exclude (may pollute git status).`
        });
      }
    }
  }
}

/**
 * Run static health checks on AI-Kit documentation in a project directory.
 */
export function checkProjectDocs(projectDir = process.cwd()) {
  const resolved = path.resolve(projectDir);
  const checkedFiles = [];
  const errors = [];
  const warnings = [];

  checkLineLimits(resolved, warnings);
  checkLinksAndPlaceholders(resolved, checkedFiles, errors, warnings);
  checkPolyrepoPollution(resolved, warnings);

  if (checkedFiles.length === 0) {
    warnings.push({
      type: 'not-initialized',
      file: '.',
      message: 'No AI-Kit files found in project directory. Run ai_kit_init first.'
    });
  }

  return {
    ok: errors.length === 0,
    projectDir: resolved,
    checkedFiles,
    errors,
    warnings
  };
}
