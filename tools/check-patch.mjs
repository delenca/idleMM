import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = process.argv[2] || path.join(root, 'N.js');
const source = fs.readFileSync(sourcePath, 'utf8');
const pattern = /(\w+)\.ApplicationMain\s*=/;
const match = pattern.exec(source);

if (!match) {
  console.error('No ApplicationMain hook found in', sourcePath);
  process.exit(1);
}

console.log('Hook found at character', match.index);
console.log('Capture group:', JSON.stringify(match[1]));
console.log('Context:', JSON.stringify(source.slice(match.index - 90, match.index + 110)));

const patched = source.replace(pattern, 'window.__idleonGame=$1;$&');
const patchedIndex = patched.indexOf('window.__idleonGame=');
console.log('Patched:', JSON.stringify(patched.slice(patchedIndex - 90, patchedIndex + 130)));

try {
  new Function(patched);
  console.log('Patched syntax: OK');
} catch (error) {
  console.error('Patched syntax: FAIL -', error.message);
  process.exitCode = 1;
}
