import { CONFIG } from '../config';
import type { Auth } from '../types';

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const css = `:root{color-scheme:light;--bg:#faf7f2;--panel:#ffffff;--sidebar:#1f1a17;--sidebar-hover:rgba(255,255,255,0.08);--sidebar-tx:#e8e1d7;--line:#e6ddd0;--tx:#1f1a17;--mut:#6f6459;--ac:#a67c37;--ac-hover:#8d672b;--danger:#b9382c;--ok:#2f7d3b;--shadow-sm:0 4px 16px rgba(31,26,23,0.05);--shadow-md:0 12px 30px rgba(31,26,23,0.08)}
*{box-sizing:border-box}
body{margin:0;font:14.5px/1.55 'DM Sans',system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--tx);-webkit-font-smoothing:antialiased}
a{color:var(--ac);text-decoration:none;transition:color .2s ease}
a:hover{color:var(--ac-hover)}
h1,h2,h3{font-family:'Cormorant Garamond',Georgia,serif;letter-spacing:0.01em}
.wrap{display:flex;min-height:100vh}
nav{width:248px;flex-shrink:0;background:var(--sidebar);color:var(--sidebar-tx);padding:24px 16px;display:flex;flex-direction:column;position:sticky;top:0;height:100vh;overflow-y:auto;border-right:1px solid rgba(166,124,55,0.2)}
nav h2{margin:0 8px 24px;font-size:24px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#f5efe6;display:flex;align-items:center;gap:8px}
nav h2::before{content:'\\266A';color:var(--ac);font-size:18px}
nav a{display:block;padding:10px 14px;margin-bottom:4px;border-radius:10px;color:#cfc6b9;font-weight:500;font-size:14px;transition:all .18s ease}
nav a:hover{background:var(--sidebar-hover);color:#ffffff;transform:translateX(3px)}
nav a.active{background:rgba(166,124,55,0.18);color:#f4d89e;border-left:3px solid var(--ac);padding-left:11px}
nav .nav-foot{margin-top:auto;padding-top:16px;border-top:1px solid rgba(255,255,255,0.09)}
nav .user-label{color:#a99e90;font-size:13px;margin:0 0 8px 14px}
nav .nav-foot button.sec{width:100%;margin-top:6px;background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.14);color:#e8e1d7}
nav .nav-foot button.sec:hover{background:rgba(185,56,44,0.25);border-color:rgba(185,56,44,0.5);color:#ffb8b0}
main{flex:1;padding:36px 40px 64px;max-width:1080px;width:100%;margin:0 auto;animation:fadeIn .3s ease both}
@keyframes fadeIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
main h1{margin:0 0 22px;font-size:34px;font-weight:600;color:var(--tx);padding-bottom:12px;border-bottom:1px solid var(--line)}
.wrap.no-auth{align-items:center;justify-content:center;padding:24px;background:radial-gradient(ellipse at top,rgba(166,124,55,0.12),transparent 65%),var(--bg)}
.wrap.no-auth main{max-width:440px;background:var(--panel);border:1px solid var(--line);border-radius:20px;padding:36px 32px;box-shadow:var(--shadow-md)}
.card{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:20px 24px;margin:16px 0;box-shadow:var(--shadow-sm);transition:box-shadow .2s ease}
.card:hover{box-shadow:var(--shadow-md)}
table{width:100%;border-collapse:collapse;margin:16px 0;background:var(--panel);border:1px solid var(--line);border-radius:14px;overflow:hidden;box-shadow:var(--shadow-sm)}
th{text-align:left;padding:12px 14px;background:#f5efe6;color:#5c5146;font-size:12px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;border-bottom:1px solid var(--line)}
td{text-align:left;padding:12px 14px;border-bottom:1px solid var(--line);vertical-align:middle}
tr:last-child td{border-bottom:none}
tbody tr:hover td{background:#fcfaf6}
input,select,textarea,button{font:inherit;padding:9px 13px;border-radius:10px;border:1px solid var(--line);background:#ffffff;color:var(--tx);transition:all .18s ease}
textarea{background:#ffffff!important;color:#1f1a17!important;border-color:var(--line)!important}
input:focus,select:focus,textarea:focus{outline:none;border-color:var(--ac);box-shadow:0 0 0 3px rgba(166,124,55,0.14)}
button{background:var(--tx);border-color:var(--tx);color:#ffffff;font-weight:500;font-size:13px;letter-spacing:0.04em;padding:9px 18px;border-radius:999px;cursor:pointer}
button:hover{background:var(--ac);border-color:var(--ac);transform:translateY(-1px);box-shadow:var(--shadow-sm)}
button.sec{background:#ffffff;border-color:var(--line);color:var(--tx)}
button.sec:hover{border-color:var(--ac);color:var(--ac);background:#faf7f2}
label{display:block;margin:12px 0 5px;color:var(--mut);font-size:13px;font-weight:500}
.err{color:var(--danger);background:#fdf0ee;border:1px solid #f0cbc6;padding:10px 14px;border-radius:10px;margin:10px 0}
.ok{color:var(--ok);background:#eaf4ec;border:1px solid #c3e2c8;padding:10px 14px;border-radius:10px;margin:10px 0}
.warn{background:#fdf6e6;border:1px solid #e8d3a2;color:#6b511b;padding:12px 14px;border-radius:10px;margin:10px 0}
.perm{display:inline-flex;align-items:center;margin:4px 12px 4px 0;padding:4px 10px;border-radius:8px;background:#f5efe6;font-size:13px}
.perm input{margin-right:6px;accent-color:var(--ac)}
form.inline{display:inline}
.menu-toggle{display:none;position:fixed;top:14px;right:14px;z-index:60;border-radius:10px;padding:8px 12px}
@media(max-width:820px){.menu-toggle{display:inline-block}nav{position:fixed;left:-260px;top:0;z-index:55;transition:left .25s ease;box-shadow:var(--shadow-md)}nav.open{left:0}main{padding:24px 16px 48px}}
@media print{nav,.menu-toggle,.no-print{display:none!important}body{background:#fff}main{max-width:none;padding:0}.card,table{box-shadow:none;border-color:#ccc}}`;

const js = `(function(){var p=location.pathname;document.querySelectorAll('nav a').forEach(function(a){var h=a.getAttribute('href');if(h&&(p===h||(h!=='/admin'&&p.startsWith(h)))){a.classList.add('active')}});var b=document.getElementById('menu-toggle');var n=document.querySelector('nav');if(b&&n){b.addEventListener('click',function(){n.classList.toggle('open')})}})();`;

export function page(title: string, body: string, auth?: Auth) {
  const menu = auth
    ? `<button id="menu-toggle" class="menu-toggle" type="button">Menu</button><nav><h2>${esc(CONFIG.storeName)}</h2>${CONFIG.adminMenu
        .filter((m) => !m.permission || auth.perms.has(m.permission))
        .map((m) => `<a href="${m.href}">${esc(m.label)}</a>`).join('')}<div class="nav-foot"><a href="/" target="_blank" rel="noopener" style="color:#f4d89e;margin-bottom:10px">View live store ↗</a><p class="user-label">${esc(auth.displayName)}</p><a href="/admin/password">Change password</a><form method="post" action="/admin/logout"><button class="sec">Log out</button></form></div></nav>`
    : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · Admin</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600;700&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet"><style>${css}</style></head><body><div class="wrap${auth ? '' : ' no-auth'}">${menu}<main><h1>${esc(title)}</h1>${body}</main></div><script>${js}</script></body></html>`;
}
