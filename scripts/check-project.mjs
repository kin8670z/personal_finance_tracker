import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const excluded = new Set(['.git', 'node_modules', 'vendor']);
const jsFiles = [];

function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!excluded.has(entry.name)) walk(join(directory, entry.name));
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      jsFiles.push(join(directory, entry.name));
    }
  }
}

walk(root);
jsFiles.sort();
let failed = false;
for (const file of jsFiles) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (error) {
    failed = true;
    process.stderr.write(`\nSyntax error: ${relative(root, file)}\n`);
    process.stderr.write(error.stderr?.toString() || error.message);
  }
}

const apiDirectory = join(root, 'api');
const apiFiles = readdirSync(apiDirectory, { withFileTypes: true })
  .filter(entry => entry.isFile() && /\.(?:js|mjs|cjs|ts)$/.test(entry.name));
const apiLimit = 12;
if (apiFiles.length > apiLimit) {
  failed = true;
  console.error(`Vercel function limit exceeded: ${apiFiles.length}/${apiLimit} files in api/`);
} else {
  console.log(`Vercel functions: ${apiFiles.length}/${apiLimit}`);
}

if (failed) process.exitCode = 1;
else console.log(`JavaScript syntax: ${jsFiles.length} files passed`);
