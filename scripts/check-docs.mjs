// 문서 재구성(2026-12-08) 뒤 개발 지식이 빠지지 않았는지 검사한다.
// - docs/archive/CLAUDE_2026-12-08.md 의 목록 줄('- ' / '  - ')이 archive 밖 문서 어딘가에 글자 그대로 있어야 함 → 없으면 실패
// - 원문에 나온 `백틱` 토큰이 archive 밖 문서에 하나도 안 나오면 실패
// - docs/features/INDEX.md 에 없는 화면(*.html)은 경고만
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const ARCHIVE = 'docs/archive/CLAUDE_2026-12-08.md';
if (!existsSync(join(ROOT, ARCHIVE))) { console.log('archive 없음 — 검사 건너뜀'); process.exit(0); }

function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out); else if (n.endsWith('.md')) out.push(p);
  }
  return out;
}
const docs = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', 'README.md'].map(f => join(ROOT, f)).filter(existsSync)
  .concat(walk(join(ROOT, 'docs')).filter(p => !relative(ROOT, p).startsWith('docs/archive/')));
const corpus = docs.map(p => readFileSync(p, 'utf8')).join('\n');
const lines = new Set(corpus.split('\n'));

const arch = readFileSync(join(ROOT, ARCHIVE), 'utf8').split('\n');
const missing = [];
arch.forEach((l, i) => {
  if (/^(  )?- /.test(l) && !lines.has(l)) missing.push(`${i + 1}번째 줄: ${l.slice(0, 80)}…`);
});
const tokMissing = [];
for (const m of new Set(arch.join('\n').match(/`[^`\n]+`/g) || [])) if (!corpus.includes(m)) tokMissing.push(m);

const htmls = readdirSync(ROOT).filter(f => f.endsWith('.html') && f !== 'nav.html');
const index = existsSync(join(ROOT, 'docs/features/INDEX.md')) ? readFileSync(join(ROOT, 'docs/features/INDEX.md'), 'utf8') : '';
const undoc = htmls.filter(f => !index.includes(f));

console.log(`문서 ${docs.length}개 · 원문 목록 줄 검사 · 백틱 토큰 검사`);
if (undoc.length) console.log(`⚠️ INDEX.md에 없는 화면 ${undoc.length}개 (경고): ${undoc.slice(0, 15).join(', ')}${undoc.length > 15 ? ' …' : ''}`);
if (missing.length || tokMissing.length) {
  if (missing.length) console.error(`❌ 옮겨지지 않은 원문 줄 ${missing.length}개\n` + missing.join('\n'));
  if (tokMissing.length) console.error(`❌ 사라진 백틱 토큰 ${tokMissing.length}개: ` + tokMissing.slice(0, 30).join(' '));
  process.exit(1);
}
console.log('✅ 원문 줄·토큰 모두 남아 있음');
