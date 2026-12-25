#!/usr/bin/env node
// Validates the repository against the CrossPoint Plugin Hub standalone layout.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const ok = [];
const fail = (msg) => errors.push(msg);
const pass = (msg) => ok.push(msg);

function safeRelativePath(p) {
  if (typeof p !== 'string' || !p || p.startsWith('/') || p.includes('\\') || p.includes('..')) return false;
  const parts = p.split('/');
  return parts.every((part) => part && part !== '.' && part !== '..');
}

// Repository root files.
for (const file of ['README.md', 'LICENSE', 'CHANGELOG.md', 'package.json']) {
  if (!fs.existsSync(path.join(ROOT, file))) fail(`missing root file: ${file}`);
}

// Exactly one direct-child *.crosspoint-plugin payload directory.
const payloads = fs.readdirSync(ROOT, { withFileTypes: true })
  .filter((e) => e.isDirectory() && e.name.endsWith('.crosspoint-plugin'))
  .map((e) => e.name);
if (payloads.length !== 1) fail(`expected exactly one *.crosspoint-plugin directory, found ${payloads.length}`);
const payloadName = payloads[0] || '';
const payloadDir = path.join(ROOT, payloadName);

const manifestPath = path.join(payloadDir, 'manifest.json');
let manifest = null;
if (!fs.existsSync(manifestPath)) {
  fail('payload missing manifest.json');
} else {
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (e) {
    fail(`manifest.json is not valid JSON: ${e.message}`);
  }
}

if (manifest) {
  const { name, title, description, author, version, files, compatibility } = manifest;
  if (typeof name !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) fail('manifest.name must be a safe lowercase id');
  if (name && payloadName && payloadName !== `${name}.crosspoint-plugin`) {
    fail(`payload directory must be ${name}.crosspoint-plugin (found ${payloadName})`);
  }
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) fail('manifest.version must be MAJOR.MINOR.PATCH');
  for (const key of ['title', 'description', 'author']) {
    if (typeof manifest[key] !== 'string' || !manifest[key].trim()) fail(`manifest.${key} is required`);
  }
  if (!Array.isArray(files) || files.length === 0) {
    fail('manifest.files must be a non-empty array of runtime files');
  } else {
    const seen = new Set();
    for (const entry of files) {
      if (!safeRelativePath(entry)) {
        fail(`unsafe manifest.files entry: ${JSON.stringify(entry)}`);
        continue;
      }
      if (seen.has(entry)) fail(`duplicate manifest.files entry: ${entry}`);
      seen.add(entry);
      const full = path.join(payloadDir, entry);
      if (!fs.existsSync(full) || !fs.statSync(full).isFile()) fail(`declared runtime file missing: ${entry}`);
    }
    for (const required of ['manifest.json', 'plugin.js']) {
      if (!seen.has(required)) fail(`manifest.files must include ${required}`);
    }
    if (!seen.has('README.md')) fail('manifest.files should include README.md');
    if (!seen.has('core.js') || !seen.has('style.css')) fail('manifest.files should include core.js and style.css');

    // The payload should contain exactly the declared runtime files (no stray/dev files).
    const actual = [];
    (function walk(dir, prefix) {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const rel = prefix ? prefix + '/' + e.name : e.name;
        if (e.isDirectory()) walk(path.join(dir, e.name), rel);
        else actual.push(rel);
      }
    })(payloadDir, '');
    const undeclared = actual.filter((f) => !seen.has(f));
    const missing = [...seen].filter((f) => !actual.includes(f));
    if (undeclared.length) fail(`undeclared files inside payload: ${undeclared.join(', ')}`);
    if (missing.length) fail(`missing payload files: ${missing.join(', ')}`);
  }
  if (compatibility != null) {
    if (typeof compatibility !== 'object' || Array.isArray(compatibility)) {
      fail('manifest.compatibility must be an object');
    } else {
      if (compatibility.firmware_family != null) {
        const fam = Array.isArray(compatibility.firmware_family)
          ? compatibility.firmware_family
          : [compatibility.firmware_family];
        if (!fam.every((f) => typeof f === 'string' && f)) fail('compatibility.firmware_family must be strings');
      }
      if (compatibility.plugin_api_min != null &&
          (!Number.isInteger(compatibility.plugin_api_min) || compatibility.plugin_api_min < 0)) {
        fail('compatibility.plugin_api_min must be a non-negative integer');
      }
      if (compatibility.requires != null &&
          (!Array.isArray(compatibility.requires) || !compatibility.requires.every((r) => typeof r === 'string' && r))) {
        fail('compatibility.requires must be an array of capability names');
      }
    }
  }
}

// Optional native Dessen app: validate its image header.
if (manifest && Array.isArray(manifest.files) && manifest.files.includes('app.bin')) {
  const appPath = path.join(payloadDir, 'app.bin');
  if (fs.existsSync(appPath)) {
    const data = fs.readFileSync(appPath);
    if (data.length < 16) {
      fail('app.bin is shorter than the Dessen header');
    } else {
      const magic = data.readUInt32LE(0);
      const memSize = data.readUInt32LE(4);
      const api = data.readUInt32LE(12);
      if (magic !== 0x314e5344) fail(`app.bin has bad Dessen magic 0x${magic.toString(16)}`);
      if ((api & 0x7fffffff) !== 1) fail(`app.bin unsupported Dessen API version 0x${api.toString(16)}`);
      if (memSize < data.length || memSize > 128 * 1024) {
        fail(`app.bin memory request ${memSize} out of range (image ${data.length})`);
      }
      pass(`Dessen app: ${data.length} bytes, ${memSize} bytes memory, API v${api & 0x7fffffff}`);
    }
  }
}

// Runtime JS syntax and privacy checks.
for (const file of ['plugin.js', 'core.js']) {
  const full = path.join(payloadDir, file);
  if (!fs.existsSync(full)) continue;
  try {
    execFileSync(process.execPath, ['--check', full], { stdio: 'pipe' });
  } catch (e) {
    fail(`${file} syntax check failed: ${e.stderr ? e.stderr.toString().trim() : e.message}`);
  }
  const text = fs.readFileSync(full, 'utf8');
  if (/https?:\/\//i.test(text)) fail(`${file} must not hard-code or require external HTTP(S) resources`);
  if (/token\.json|wifi\.json|opds\.json|koreader\.json/.test(text)) fail(`${file} references a protected credential store`);
}

// Payload must not ship secrets or local config files.
if (fs.existsSync(payloadDir)) {
  for (const forbidden of ['token.json', 'wifi.json', 'opds.json', 'koreader.json', 'config.json', '.env']) {
    if (fs.existsSync(path.join(payloadDir, forbidden))) fail(`payload contains forbidden file: ${forbidden}`);
  }
}

// Tests must exist and pass (invoked separately by `npm test`; here just check presence).
if (!fs.existsSync(path.join(ROOT, 'tests', 'core.test.js'))) fail('missing tests/core.test.js');
if (!fs.existsSync(path.join(ROOT, 'tests', 'fixtures', 'reading_sessions.jsonl'))) fail('missing test fixture');
if (!fs.existsSync(path.join(ROOT, 'tests', 'app.scenarios'))) fail('missing tests/app.scenarios');

if (errors.length) {
  console.error('Validation FAILED:');
  for (const e of errors) console.error(' - ' + e);
  process.exit(1);
}
pass('repository layout and payload files are valid');
pass(`plugin id: ${manifest.name} ${manifest.version}`);
pass(`runtime files: ${manifest.files.length}`);
console.log('Validation OK:');
for (const line of ok) console.log(' - ' + line);
