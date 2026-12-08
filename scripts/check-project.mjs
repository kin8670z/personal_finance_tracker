import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { Script } from 'node:vm';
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

// HTML 안 인라인 <script>도 문법 검사 (2026-12-08: recipes.html 오류가 이 검사가 없어 운영까지 나감)
const htmlFiles = readdirSync(root).filter(f => f.endsWith('.html')).sort();
let inlineCount = 0;
for (const f of htmlFiles) {
  const html = readFileSync(join(root, f), 'utf8');
  const re = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    const attrs = m[1] || '';
    if (/\ssrc\s*=/i.test(attrs) || !m[2].trim()) continue;
    const type = (attrs.match(/type\s*=\s*["']?([^"'\s>]+)/i) || [])[1];
    if (type && !/^(text|application)\/javascript$/i.test(type)) continue; // module·json 등은 건너뜀
    inlineCount++;
    try { new Script(m[2], { filename: f }); }
    catch (error) {
      failed = true;
      const line = html.slice(0, m.index).split('\n').length;
      process.stderr.write(`\nSyntax error: ${f} (<script> 시작 ${line}줄): ${error.message}\n`);
    }
  }
}
if (!failed) console.log(`Inline scripts: ${inlineCount} blocks in ${htmlFiles.length} HTML files passed`);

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
