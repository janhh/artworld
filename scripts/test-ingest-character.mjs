#!/usr/bin/env node
// test-ingest-character.mjs – disposable-fixture regression tests for
// scripts/ingest-character.sh. Never writes the real manifest or assets.
//
// Usage: node scripts/test-ingest-character.mjs

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const TMP_ROOT = '/tmp/opencode';
const INGEST_SOURCE = path.join(REPO_ROOT, 'scripts', 'ingest-character.sh');
const VALIDATOR_SOURCE = path.join(REPO_ROOT, 'scripts', 'validate-characters.mjs');

const results = [];
let failures = 0;

function check(name, fn) {
  try {
    fn();
    results.push(`PASS ${name}`);
  } catch (error) {
    failures += 1;
    results.push(`FAIL ${name}: ${error.message}`);
  }
}

function seedManifest(invalidModel = false) {
  const entry = {
    id: 'seed-character',
    file: './assets/drawings/seed.png',
    name: 'Seed',
    behavior: 'roaming',
    habitat: 'land',
    description: 'Seed entry for ingest fixtures.',
    crop: { x: 0, y: 0, width: 1, height: 1 },
  };
  if (invalidModel) {
    entry.model = { version: 999, parts: [{ type: 'sphere', color: '#ffffff' }] };
  }
  return [entry];
}

function createFixture({ invalidModel = false } = {}) {
  const root = fs.mkdtempSync(path.join(TMP_ROOT, 'artworld-ingest-test-'));
  fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  fs.mkdirSync(path.join(root, 'assets', 'raw'), { recursive: true });
  fs.mkdirSync(path.join(root, 'assets', 'drawings', 'web'), { recursive: true });
  fs.copyFileSync(INGEST_SOURCE, path.join(root, 'scripts', 'ingest-character.sh'));
  fs.copyFileSync(VALIDATOR_SOURCE, path.join(root, 'scripts', 'validate-characters.mjs'));
  fs.writeFileSync(
    path.join(root, 'src', 'characters.json'),
    `${JSON.stringify(seedManifest(invalidModel), null, 2)}\n`,
    'utf8',
  );

  // Sentinel bytes let us prove reuse never overwrites existing assets.
  fs.writeFileSync(path.join(root, 'assets', 'drawings', 'seed.png'), 'SEED-PNG-BYTES', 'utf8');
  fs.writeFileSync(path.join(root, 'assets', 'drawings', 'web', 'seed.jpg'), 'SEED-JPG-BYTES', 'utf8');
  fs.writeFileSync(path.join(root, 'assets', 'raw', 'IMG_TEST.HEIC'), 'FAKE-HEIC-BYTES', 'utf8');
  fs.writeFileSync(path.join(root, 'assets', 'drawings', 'IMG_TEST.png'), 'REUSED-PNG-SENTINEL', 'utf8');
  fs.writeFileSync(path.join(root, 'assets', 'drawings', 'web', 'IMG_TEST.jpg'), 'REUSED-JPG-SENTINEL', 'utf8');
  return root;
}

function manifestPath(root) {
  return path.join(root, 'src', 'characters.json');
}

function snapshotAssets(root) {
  const drawings = path.join(root, 'assets', 'drawings');
  const entries = [];
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir).sort()) {
      const absolute = path.join(dir, name);
      const stat = fs.statSync(absolute);
      if (stat.isDirectory()) walk(absolute);
      else entries.push(path.relative(drawings, absolute) + ':' + fs.readFileSync(absolute, 'utf8'));
    }
  };
  walk(drawings);
  return entries.join('\n');
}

function runIngest(root, args) {
  return spawnSync('bash', [path.join(root, 'scripts', 'ingest-character.sh'), ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, TMPDIR: TMP_ROOT },
  });
}

function baseArgs(id, extra = []) {
  return [
    '--source', 'IMG_TEST.HEIC',
    '--id', id,
    '--name', `Name ${id}`,
    '--description', `Description ${id}`,
    '--behavior', 'roaming',
    '--habitat', 'land',
    ...extra,
  ];
}

function expectUnchanged(root, manifestBefore, assetsBefore) {
  assert.equal(fs.readFileSync(manifestPath(root), 'utf8'), manifestBefore, 'manifest changed');
  assert.equal(snapshotAssets(root), assetsBefore, 'assets changed');
}

function testSuccessCases() {
  const root = createFixture();
  try {
    const manifestBefore = fs.readFileSync(manifestPath(root), 'utf8');
    const assetsBefore = snapshotAssets(root);

    // 1. Omitted --crop appends the full normalized image and the preview hint.
    const omitted = runIngest(root, baseArgs('fixture-default'));
    check('omitted crop succeeds', () => {
      assert.equal(omitted.status, 0, omitted.stderr);
      assert.match(omitted.stdout, /Gjenbruker eksisterende PNG\/JPEG-par/);
      assert.match(omitted.stdout, /node scripts\/preview-character\.mjs fixture-default/);
    });
    check('omitted crop stores 0,0,1,1', () => {
      const manifest = JSON.parse(fs.readFileSync(manifestPath(root), 'utf8'));
      assert.equal(manifest.length, 2);
      assert.deepEqual(manifest[1].crop, { x: 0, y: 0, width: 1, height: 1 });
      assert.equal(manifest[1].id, 'fixture-default');
      assert.equal(manifest[1].file, './assets/drawings/IMG_TEST.png');
    });
    check('omitted crop keeps sentinel assets', () => {
      assert.equal(snapshotAssets(root), assetsBefore);
    });
    check('omitted crop final validation ran', () => {
      assert.match(omitted.stdout, /OK: 2 karakterer/);
    });

    // 2. Explicit crop is stored unchanged; same source is reused.
    const explicitBefore = fs.readFileSync(manifestPath(root), 'utf8');
    const explicit = runIngest(root, baseArgs('fixture-explicit', ['--crop', '0.1,0.2,0.3,0.4']));
    check('explicit crop succeeds and reuses source', () => {
      assert.equal(explicit.status, 0, explicit.stderr);
      assert.match(explicit.stdout, /Gjenbruker eksisterende PNG\/JPEG-par/);
      assert.match(explicit.stdout, /node scripts\/preview-character\.mjs fixture-explicit/);
    });
    check('explicit crop stored unchanged', () => {
      const manifest = JSON.parse(fs.readFileSync(manifestPath(root), 'utf8'));
      assert.equal(manifest.length, 3);
      assert.deepEqual(manifest[2].crop, { x: 0.1, y: 0.2, width: 0.3, height: 0.4 });
    });
    check('explicit crop keeps sentinel assets', () => {
      assert.equal(snapshotAssets(root), assetsBefore);
    });
    assert.ok(explicitBefore.length > 0);

    // 3. Malformed and out-of-range crops fail before the manifest changes.
    for (const [label, crop] of [
      ['malformed crop', '0.1,0.2,0.3'],
      ['out-of-range crop', '0.5,0.5,0.6,0.2'],
    ]) {
      const before = fs.readFileSync(manifestPath(root), 'utf8');
      const beforeAssets = snapshotAssets(root);
      const result = runIngest(root, baseArgs('fixture-failure', ['--crop', crop]));
      check(label + ' fails cleanly', () => {
        assert.notEqual(result.status, 0);
        assert.match(result.stderr, /Feil:|Crop/);
        expectUnchanged(root, before, beforeAssets);
      });
    }

    // 4. Duplicate id fails without touching the manifest or assets.
    {
      const before = fs.readFileSync(manifestPath(root), 'utf8');
      const beforeAssets = snapshotAssets(root);
      const result = runIngest(root, baseArgs('fixture-default'));
      check('duplicate id fails cleanly', () => {
        assert.notEqual(result.status, 0);
        assert.match(result.stderr, /Duplikat id "fixture-default"/);
        expectUnchanged(root, before, beforeAssets);
      });
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function testStagedValidatorFailure() {
  const root = createFixture({ invalidModel: true });
  try {
    const before = fs.readFileSync(manifestPath(root), 'utf8');
    const beforeAssets = snapshotAssets(root);
    const result = runIngest(root, baseArgs('fixture-staged-fail'));
    check('staged validator failure leaves manifest untouched', () => {
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /valideringen feilet/);
      expectUnchanged(root, before, beforeAssets);
    });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function main() {
  fs.mkdirSync(TMP_ROOT, { recursive: true });
  testSuccessCases();
  testStagedValidatorFailure();
  console.log(results.join('\n'));
  if (failures > 0) {
    console.error(`\n${failures} ingest-test(s) feilet.`);
    process.exit(1);
  }
  console.log('\nAlle ingest-tester besto.');
}

main();
