#!/usr/bin/env node
// static.mjs – project "static" verification profile.
//
// Runs only Node built-ins and the project's existing scripts:
//   1. parse every src/*.js, scripts/*.mjs and verification/*.mjs as an ES module
//   2. validate src/characters.json with scripts/validate-characters.mjs
//   3. run the disposable ingest regression suite
//   4. reproduce the Pages layout in a unique /tmp/opencode/ staging directory
//   5. verify every manifest web-JPEG exists in that staged layout
//   6. run git diff --check
//
// The repository is never modified. The staging directory is removed on both
// success and failure; pre-existing /tmp/opencode/ content is left alone.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const TMP_ROOT = '/tmp/opencode';
const STAGING_PREFIX = 'artworld-verify-static-';

const results = [];
let failures = 0;

function record(name, ok, detail = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ': ' + detail : ''}`);
  if (!ok) failures += 1;
}

/** Keeps failure details short enough for the runner's output limit. */
function summarize(text, lines = 5) {
  return String(text || '')
    .trim()
    .split('\n')
    .filter(Boolean)
    .slice(-lines)
    .join(' | ');
}

function runNode(args, options = {}) {
  return spawnSync(process.execPath, args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    timeout: 180000,
    maxBuffer: 16 * 1024 * 1024,
    ...options,
  });
}

function moduleFiles() {
  const files = [];
  const directories = [
    ['src', (name) => name.endsWith('.js')],
    ['scripts', (name) => name.endsWith('.mjs')],
    ['verification', (name) => name.endsWith('.mjs')],
  ];
  for (const [directory, accept] of directories) {
    const absolute = path.join(REPO_ROOT, directory);
    for (const name of fs.readdirSync(absolute).sort()) {
      if (accept(name)) files.push(`${directory}/${name}`);
    }
  }
  return files;
}

function checkModuleSyntax() {
  const files = moduleFiles();
  const broken = [];
  for (const relative of files) {
    const source = fs.readFileSync(path.join(REPO_ROOT, relative), 'utf8');
    const result = spawnSync(process.execPath, ['--input-type=module', '--check'], {
      cwd: REPO_ROOT,
      input: source,
      encoding: 'utf8',
      timeout: 60000,
    });
    if (result.error) broken.push(`${relative} (${result.error.message})`);
    else if (result.status !== 0) broken.push(`${relative} (${summarize(result.stderr, 1)})`);
  }
  record(`ES module syntax for ${files.length} files`, broken.length === 0, broken.join(' | '));
}

function checkExistingScript(name, relative) {
  const result = runNode([relative]);
  if (result.error) {
    record(name, false, result.error.message);
    return;
  }
  record(
    name,
    result.status === 0,
    result.status === 0 ? '' : summarize(`${result.stdout || ''}\n${result.stderr || ''}`),
  );
}

/** Reproduces the "Prepare static site" step from .github/workflows/pages.yml. */
function stageSite(workDir) {
  const site = path.join(workDir, 'site');
  fs.mkdirSync(path.join(site, 'assets', 'drawings'), { recursive: true });
  fs.copyFileSync(path.join(REPO_ROOT, 'index.html'), path.join(site, 'index.html'));
  fs.cpSync(path.join(REPO_ROOT, 'src'), path.join(site, 'src'), { recursive: true });
  fs.cpSync(
    path.join(REPO_ROOT, 'assets', 'drawings', 'web'),
    path.join(site, 'assets', 'drawings', 'web'),
    { recursive: true },
  );
  return site;
}

function webCopyOf(file) {
  return file.replace('/drawings/', '/drawings/web/').replace(/\.png$/i, '.jpg');
}

function checkStagedLayout(site) {
  const required = [
    'index.html',
    'src/main.js',
    'src/characters.json',
    'src/styles.css',
    'src/vendor/three.module.min.js',
  ];
  const missing = required.filter((relative) => !fs.existsSync(path.join(site, relative)));
  record('Pages staging layout', missing.length === 0, missing.join(' | '));

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(site, 'src', 'characters.json'), 'utf8'));
  } catch (error) {
    record('staged manifest web copies', false, error.message);
    return;
  }
  if (!Array.isArray(manifest) || manifest.length === 0) {
    record('staged manifest web copies', false, 'manifest is empty or not a list');
    return;
  }

  // Mirrors the "Verify drawings have web copies" workflow step.
  const missingCopies = [...new Set(manifest.map((entry) => webCopyOf(entry.file)))]
    .filter((relative) => !fs.existsSync(path.join(site, relative)));
  record(
    `staged web copies for ${new Set(manifest.map((entry) => webCopyOf(entry.file))).size} files`,
    missingCopies.length === 0,
    missingCopies.join(' | '),
  );
}

function checkGitWhitespace() {
  const result = spawnSync('git', ['diff', '--check'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    timeout: 120000,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) {
    record('git diff --check', false, result.error.message);
    return;
  }
  record(
    'git diff --check',
    result.status === 0,
    result.status === 0 ? '' : summarize(`${result.stdout || ''}\n${result.stderr || ''}`),
  );
}

function removeStaging(workDir) {
  const resolved = path.resolve(workDir);
  const root = path.resolve(TMP_ROOT) + path.sep;
  if (!resolved.startsWith(root) || !path.basename(resolved).startsWith(STAGING_PREFIX)) {
    throw new Error(`refusing to remove unexpected directory: ${resolved}`);
  }
  fs.rmSync(resolved, { recursive: true, force: true });
  if (fs.existsSync(resolved)) throw new Error(`staging directory still exists: ${resolved}`);
}

function main() {
  fs.mkdirSync(TMP_ROOT, { recursive: true });

  checkModuleSyntax();
  checkExistingScript('character manifest validation', 'scripts/validate-characters.mjs');
  checkExistingScript('ingest regression suite', 'scripts/test-ingest-character.mjs');

  let workDir = null;
  try {
    workDir = fs.mkdtempSync(path.join(TMP_ROOT, STAGING_PREFIX));
    checkStagedLayout(stageSite(workDir));
  } catch (error) {
    record('Pages staging layout', false, error.message);
  } finally {
    if (workDir) {
      try {
        removeStaging(workDir);
        record('staging cleanup', true);
      } catch (error) {
        record('staging cleanup', false, error.message);
      }
    }
  }

  checkGitWhitespace();

  console.log(results.join('\n'));
  if (failures > 0) {
    console.error(`\n${failures} static verification step(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log('\nStatic verification passed.');
  }
}

main();
