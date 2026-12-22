import { CONFIG } from '../config';
import { esc } from './layout';
import { t } from '../store/text';

const css = `:root{color-scheme:dark;--bg:#0f1115;--panel:#161a21;--line:#262c37;--tx:#e6e8ec;--mut:#9aa3b2;--ac:#e8b04a}
*{box-sizing:border-box}body{margin:0;font:16px system-ui,sans-serif;background:var(--bg);color:var(--tx)}a{color:inherit;text-decoration:none}
header{display:flex;gap:16px;align-items:center;flex-wrap:wrap;padding:14px 20px;border-bottom:1px solid var(--line);background:var(--panel)}
header .logo{font-weight:700;font-size:20px;color:var(--ac)}header form{flex:1;min-width:180px;display:flex;gap:6px}header input{flex:1}
main{max-width:1100px;margin:0 auto;padding:24px 20px}footer{text-align:center;color:var(--mut);padding:30px 20px;border-top:1px solid var(--line)}
input,select,button,.btn{font:inherit;padding:9px 12px;border-radius:8px;border:1px solid #333b49;background:var(--bg);color:inherit}
button,.btn{background:var(--ac);border-color:var(--ac);color:#1a1405;font-weight:600;cursor:pointer;display:inline-block}button:disabled{opacity:.4;cursor:not-allowed}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:16px}.pc{background:var(--panel);border:1px solid var(--line);border-radius:12px;overflow:hidden;display:block}
.pc img{width:100%;aspect-ratio:1;object-fit:cover;background:#222833}.pc div{padding:12px}.pc h3{margin:4px 0 8px;font-size:15px;font-weight:600}
.hero{padding:48px 0;text-align:center}.hero h1{font-size:34px;margin:0 0 8px}.mut,small{color:var(--mut)}.err{color:#ff8a8a}
.filters{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px}.two{display:grid;grid-template-columns:1fr 1fr;gap:28px}
table{width:100%;border-collapse:collapse}td,th{padding:10px 6px;border-bottom:1px solid var(--line);text-align:left;vertical-align:middle}
.thumbs img{width:64px;height:64px;object-fit:cover;border-radius:8px;margin:6px 6px 0 0;background:#222833}.pager{margin:20px 0;display:flex;gap:16px}
@media(max-width:720px){.two{grid-template-columns:1fr}.hero h1{font-size:26px}}`;

export function shop(title: string, body: string, o: { cart: number; desc?: string; q?: string }) {
  return `<!doctype html><html lang="${CONFIG.storeLang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | ${esc(CONFIG.storeName)}</title>
<meta name="description" content="${esc((o.desc || t('heroSub')).slice(0, 155))}"><style>${css}</style></head><body>
<header><a class="logo" href="/">${esc(CONFIG.storeName)}</a>
<form action="/products"><input name="q" value="${esc(o.q || '')}" placeholder="${t('searchPlaceholder')}"><button>${t('search')}</button></form>
<a href="/cart">${t('cart')} (${o.cart})</a></header><main>${body}</main><footer>${esc(CONFIG.storeName)} · ${t('footer')}</footer></body></html>`;
}
