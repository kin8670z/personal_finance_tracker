import {readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const cwd=process.cwd();
const read=file=>readFileSync(resolve(cwd,file),'utf8');
const checked=process.argv.includes('--check');
const nav=read('nav.html'),hub=read('pwa.js').match(/^\s*\['health', '([^']+)', '([^']+)', \[([^\]]+)\]\],/m);
if(!hub)throw Error('Missing health group in pwa.js');
const [,icon,title,paths]=hub,files=[...paths.matchAll(/'([a-z]+\.html)'/g)].map(m=>m[1]);
if(files.length!==7||new Set(files).size!==7)throw Error('Expected seven unique health routes');
const labels=Object.fromEntries([...nav.matchAll(/<a href="\.\/([a-z]+\.html)" class="nav-item[^"]*">([\s\S]*?)<\/a>/g)].map(([,file,html])=>[file,html.replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim()]));
const marker=/<!-- DD:HEALTH-HUB START -->[\s\S]*?<!-- DD:HEALTH-HUB END -->/;
const asc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function block(file){
 const tabs=files.map(f=>{const label=labels[f];if(!label)throw Error('Missing nav label for '+f);const current=f===file;return `<a href="./${f}" class="${current?'hh-on':'hh-tab'}"${current?' aria-current="page"':''}>${asc(label)}</a>`});
 return `<!-- DD:HEALTH-HUB START -->
<header id="hubHead" class="card dd-ui-first-hub">
  <div class="dd-ui-first-hub-row">
    <button type="button" onclick="openSideNav()" aria-label="메뉴 열기" class="hh-btn">☰</button>
    <h1 class="dd-ui-first-hub-title"><a href="./today.html" title="오늘 화면으로" class="hh-title">${asc(icon)} ${asc(title)}</a></h1>
  </div>
  <nav id="hubTabs" aria-label="${asc(title)}">${tabs.join('')}</nav>
</header>
<script>(function(){var b=document.getElementById('hubTabs'),a=b.querySelector('[aria-current]');if(a&&b.scrollWidth>b.clientWidth)b.scrollLeft=Math.max(0,a.offsetLeft-(b.clientWidth-a.offsetWidth)/2);var m=document.querySelector('#hubHead .hh-btn');m.addEventListener('click',function(e){if(document.getElementById('sideNav')&&document.getElementById('sideNavBackdrop')&&typeof window.openSideNav==='function')return;e.preventDefault();e.stopImmediatePropagation();location.href='./today.html'},true)})()</script>
<!-- DD:HEALTH-HUB END -->`;
}
let n=0;
for(const f of files){
 const old=read(f);let next;
 if(marker.test(old))next=old.replace(marker,block(f));
 else {
   const re=/<header\b([^>]*)>([\s\S]*?)<\/header>/;
   if(!re.test(old))throw Error('Missing old header: '+f);
   next=old.replace(re,(_,attrs,html)=>{
     const details=html.replace(/<button\b[^>]*onclick="openSideNav\(\)"[^>]*>[\s\S]*?<\/button>\s*/,'').replace(/<h1\b[^>]*>[\s\S]*?<\/h1>/,'');
     if(details===html)throw Error('Missing legacy title: '+f);
     return block(f)+`\n<section${attrs} aria-label="화면별 기능">${details}</section>`;
   });
 }
 if(f==='lablog.html'){
   // Keep ordinary fallback links usable without pwa.js, below rather than above the first-paint shell.
   const fallback='<div id="sharedNav"><a href="./today.html">☀️ 오늘</a> · <a href="./">💰 가계부</a></div>';
   const host=/<div id="sharedNav">[\s\S]*?<\/div>/;
   if(!host.test(next)||!next.includes('</body>'))throw Error('Missing lablog fallback host');
   next=next.replace(host,'').replace('</body>',fallback+'</body>');
 }
 if(old!==next){n++;if(!checked)writeFileSync(resolve(cwd,f),next)}
}
if(checked&&n)throw Error(n+' stale generated health headers');
console.log(`${files.length} health headers ${checked?'verified':'generated'}`);
