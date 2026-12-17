/**
 * Reproducible same-origin integration of the React/Three.js tour into the
 * existing Digital Collections owner portal. No iframe or external site link.
 * Invoked by the portal Vercel build with the portal source root as argv[2].
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const tourRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const portalRoot = path.resolve(process.argv[2] || process.cwd());
const out = path.join(portalRoot, 'dist');
const sourceOut = path.join(tourRoot, 'dist');
const API = 'https://xkoggxlusqxijfopppbk.supabase.co';
const KEY = 'sb_publishable_fIkW7GpozbB7UM2oXEQIdA_nT7-pGM4';

execFileSync('npm', ['install', '--no-audit', '--no-fund', '--legacy-peer-deps'], { cwd: tourRoot, stdio: 'inherit' });
execFileSync(path.join(tourRoot, 'node_modules', '.bin', 'vite'), ['build'], { cwd: tourRoot, stdio: 'inherit' });

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const name of fs.readdirSync(portalRoot)) {
  if ((name.endsWith('.html') || name.endsWith('.js')) && name !== 'virtual-tour.html') {
    fs.copyFileSync(path.join(portalRoot, name), path.join(out, name));
  }
}
for (const name of fs.readdirSync(sourceOut)) {
  if (name !== 'index.html') {
    fs.cpSync(path.join(sourceOut, name), path.join(out, name), { recursive: true });
  }
}

// Preserve the existing portal navigation; escape its raw CSS newlines for valid JavaScript.
const shellPath = path.join(out, 'unified-shell.js');
if (fs.existsSync(shellPath)) {
  const shell = fs.readFileSync(shellPath, 'utf8');
  const startTag = 'style.textContent="';
  const from = shell.indexOf(startTag);
  const start = from + startTag.length;
  const end = shell.indexOf('";', start);
  if (from >= 0 && end > start) {
    const rawCss = shell.slice(start, end);
    const repaired = shell.slice(0, start)
      + rawCss.replace(/\r/g, '\\r').replace(/\n/g, '\\n')
      + shell.slice(end);
    fs.writeFileSync(shellPath, repaired);
  }
}

const original = fs.readFileSync(path.join(sourceOut, 'index.html'), 'utf8');
const entry = original.match(/<script[^>]*type="module"[^>]*src="([^"]+)"/)?.[1];
const stylesheet = original.match(/href="([^"]+\.css)"/)?.[1];
if (!entry || !stylesheet || !entry.startsWith('/assets/') || !stylesheet.startsWith('/assets/')) {
  throw new Error('Tour build did not produce the expected local entrypoint and CSS; refusing deployment');
}
const boot = `
(() => {
  'use strict';
  const api = ${JSON.stringify(API)};
  const key = ${JSON.stringify(KEY)};
  const gate = document.getElementById('tour-gate');
  const root = document.getElementById('root');
  const fail = (message) => {
    gate.hidden = false;
    gate.querySelector('[data-status]').textContent = message;
    gate.querySelector('[data-actions]').hidden = false;
  };
  const savedSession = () => {
    try {
      return JSON.parse(localStorage.getItem('dc_session') || sessionStorage.getItem('dc_session') || 'null');
    } catch (_) {
      return null;
    }
  };
  (async () => {
    try {
      let session = savedSession();
      if (!session?.access_token) { fail('يلزم تسجيل الدخول إلى المنظومة أولًا.'); return; }
      if (session.expires_at && Number(session.expires_at) <= Date.now() / 1000 + 30 && session.refresh_token) {
        const refresh = await fetch(api + '/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: session.refresh_token }),
        });
        if (refresh.ok) {
          session = await refresh.json();
          localStorage.setItem('dc_session', JSON.stringify(session));
        }
      }
      const check = await fetch(api + '/functions/v1/owner-dashboard', {
        method: 'GET',
        headers: { apikey: key, Authorization: 'Bearer ' + session.access_token },
        cache: 'no-store',
      });
      if (!check.ok) { fail(check.status === 401 || check.status === 403 ? 'لا تتوفر جلسة مالك صالحة لعرض الجولة.' : 'تعذّر التحقق من صلاحيات المالك.'); return; }
      root.hidden = false;
      root.style.display = 'block';
      gate.remove();
      await import(${JSON.stringify(entry)});
    } catch (err) {
      fail('تعذّر تحميل الجولة. تحقق من الاتصال، ثم أعد المحاولة.');
    }
  })();
})();
`;

const page = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<title>الجولة الافتراضية | منظومة التحصيل الرقمي</title>
<link rel="stylesheet" href="${stylesheet}">
<script src="/shared-auth.js"></script>
<style>
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;width:100%;height:100%;background:#091523}
body{color:white;overflow:hidden;font-family:Tahoma,Arial,sans-serif}
body>header{height:66px;background:#10263a;color:#fff;padding:12px 23px;display:flex;justify-content:space-between;align-items:center;gap:12px;position:relative;z-index:50}
body>header h1{margin:0;font-size:16px;font-weight:700}
body>header p{margin:3px 0 0;font-size:11px;opacity:.75}
body>header a{font-size:12px;color:#b5f7db;text-decoration:none}
#root{height:calc(100dvh - 66px)!important;min-height:0;width:100%;display:none;position:relative}
#root>main{height:100%!important}
#tour-gate{height:calc(100dvh - 66px);display:grid;place-items:center;padding:22px;text-align:center;background:#091523}
#tour-gate[hidden]{display:none}
.tour-gate-card{background:#173047;color:white;border:1px solid #285269;border-radius:16px;max-width:420px;padding:25px 22px;line-height:1.8}
.tour-gate-card a,.tour-gate-card button{color:white;background:#087c69;border:0;border-radius:8px;padding:9px 12px;display:inline-block;text-decoration:none;margin:10px 4px;font:600 12px Tahoma,Arial,sans-serif;cursor:pointer}
@media(max-width:767px){body>header{height:58px;padding:8px 14px}body>header h1{font-size:13px}body>header p{font-size:10px}#root,#tour-gate{height:calc(100dvh - 58px)!important}}
</style>
</head>
<body>
<header><div><h1>الجولة الافتراضية ثلاثية الأبعاد</h1><p>منظومة التحصيل الرقمي · المشهد التشغيلي الموحد</p></div><a href="/">مكتب المالك</a></header>
<section id="tour-gate" aria-live="polite"><div class="tour-gate-card"><strong>التحقق من جلسة المالك</strong><p data-status>جاري التحقق من صلاحيات الوصول إلى المنظومة...</p><div data-actions hidden><a href="/">العودة لتسجيل الدخول</a><button type="button" onclick="location.reload()">إعادة المحاولة</button></div></div></section>
<div id="root" hidden></div>
<script src="/unified-shell.js" defer></script>
<script>${boot}</script>
</body></html>`;

fs.writeFileSync(path.join(out, 'virtual-tour.html'), page);
const count = fs.readdirSync(path.join(out, 'assets')).length;
console.log('Integrated deployment ready: portal pages + same-origin tour, assets: ' + count + ', entry: ' + entry);
