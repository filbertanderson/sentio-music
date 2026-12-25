import { CONFIG } from '../config';
import { esc } from './layout';
import { t } from '../store/text';

const css = `
:root {
  color-scheme: light;
  --bg: #faf7f2;
  --panel: #ffffff;
  --panel-alt: #f3ede3;
  --line: #e6ddd0;
  --tx: #1f1a17;
  --mut: #6f6459;
  --ac: #a67c37;
  --ac-hover: #8d672b;
  --ac-ink: #ffffff;
  --shadow-sm: 0 4px 16px rgba(31, 26, 23, 0.05);
  --shadow-md: 0 14px 36px rgba(31, 26, 23, 0.10);
}

* { box-sizing: border-box; }

html { scroll-behavior: smooth; }

body {
  margin: 0;
  font: 15px/1.6 'DM Sans', system-ui, -apple-system, sans-serif;
  background: var(--bg);
  color: var(--tx);
  -webkit-font-smoothing: antialiased;
}

a { color: inherit; text-decoration: none; transition: color .2s ease; }

h1, h2, h3, .logo {
  font-family: 'Cormorant Garamond', Georgia, serif;
  letter-spacing: 0.01em;
}

/* Thin Brass Scroll Progress Bar */
#progress {
  position: fixed;
  top: 0;
  left: 0;
  height: 2px;
  width: 0%;
  background: var(--ac);
  z-index: 100;
  transition: width 0.08s linear;
}

/* Sticky Frosted Glass Header */
header {
  position: sticky;
  top: 0;
  z-index: 50;
  display: flex;
  gap: 20px;
  align-items: center;
  flex-wrap: wrap;
  padding: 16px 28px;
  border-bottom: 1px solid rgba(166, 124, 55, 0.16);
  background: rgba(250, 247, 242, 0.86);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

header .logo {
  font-weight: 700;
  font-size: 27px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--tx);
  display: flex;
  align-items: center;
  gap: 8px;
}

header .logo::before {
  content: '♪';
  color: var(--ac);
  font-size: 20px;
  font-weight: 400;
}

header form {
  flex: 1;
  min-width: 200px;
  max-width: 520px;
  margin: 0 auto;
  display: flex;
  gap: 8px;
}

header input {
  flex: 1;
  border-radius: 999px;
  padding: 10px 18px;
  background: #ffffff;
  border: 1px solid var(--line);
  box-shadow: inset 0 1px 2px rgba(31, 26, 23, 0.03);
}

header input:focus {
  outline: none;
  border-color: var(--ac);
  box-shadow: 0 0 0 3px rgba(166, 124, 55, 0.14);
}

header a[href="/cart"] {
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 9px 18px;
  border: 1px solid var(--line);
  background: #ffffff;
  border-radius: 999px;
  transition: all .2s ease;
}

header a[href="/cart"]:hover {
  border-color: var(--ac);
  color: var(--ac);
  transform: translateY(-1px);
  box-shadow: var(--shadow-sm);
}

main {
  max-width: 1180px;
  margin: 0 auto;
  padding: 36px 24px 72px;
  animation: fadeUp 0.55s ease both;
}

@keyframes fadeUp {
  from { opacity: 0; transform: translateY(12px); }
  to { opacity: 1; transform: translateY(0); }
}

/* Inputs & Buttons */
input, select, button, .btn {
  font: inherit;
  padding: 10px 16px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--panel);
  color: var(--tx);
  transition: all .2s ease;
}

input:focus, select:focus {
  outline: none;
  border-color: var(--ac);
  box-shadow: 0 0 0 3px rgba(166, 124, 55, 0.14);
}

button, .btn {
  background: var(--tx);
  border-color: var(--tx);
  color: #ffffff;
  font-weight: 500;
  font-size: 13px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 10px 22px;
  cursor: pointer;
  display: inline-block;
  border-radius: 999px;
}

button:hover, .btn:hover {
  background: var(--ac);
  border-color: var(--ac);
  transform: translateY(-1px);
  box-shadow: var(--shadow-sm);
}

button:active, .btn:active {
  transform: translateY(0);
}

button:disabled {
  opacity: .4;
  cursor: not-allowed;
  transform: none;
  box-shadow: none;
}

/* Bright Acoustic Hero */
.hero {
  position: relative;
  padding: 88px 24px 72px;
  text-align: center;
  margin-bottom: 36px;
  border-radius: 24px;
  background:
    radial-gradient(ellipse at top center, rgba(166, 124, 55, 0.12) 0%, rgba(250, 247, 242, 0) 68%),
    linear-gradient(180deg, #ffffff 0%, #f5efe6 100%);
  border: 1px solid var(--line);
  box-shadow: var(--shadow-sm);
}

.hero h1 {
  font-size: clamp(40px, 6vw, 64px);
  font-weight: 600;
  line-height: 1.06;
  margin: 0 0 14px;
  color: var(--tx);
}

.hero p {
  max-width: 560px;
  margin: 0 auto 24px;
  color: var(--mut);
  font-size: 16px;
}

/* Filters */
.filters {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 28px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--line);
}

/* Instrument Cards Grid */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(238px, 1fr));
  gap: 24px;
}

.pc {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 16px;
  overflow: hidden;
  display: block;
  box-shadow: var(--shadow-sm);
  transition: transform .28s cubic-bezier(.2,.8,.2,1), border-color .28s ease, box-shadow .28s ease;
}

.pc:hover {
  transform: translateY(-6px);
  border-color: rgba(166, 124, 55, 0.5);
  box-shadow: var(--shadow-md);
}

.pc img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  background: var(--panel-alt);
  display: block;
  transition: transform .45s cubic-bezier(.2,.8,.2,1);
}

.pc:hover img {
  transform: scale(1.04);
}

.pc div {
  padding: 16px 18px 20px;
}

.pc h3 {
  margin: 4px 0 8px;
  font-size: 21px;
  font-weight: 600;
  line-height: 1.2;
  color: var(--tx);
}

.mut, small { color: var(--mut); }
.err { color: #b9382c; }

/* Product Detail Layout */
.two {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 40px;
  align-items: start;
}

.two > div:first-child img:first-of-type {
  width: 100%;
  border-radius: 18px;
  border: 1px solid var(--line);
  background: var(--panel-alt);
  box-shadow: var(--shadow-sm);
}

.thumbs {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 12px;
}

.thumbs img {
  width: 68px;
  height: 68px;
  object-fit: cover;
  border-radius: 10px;
  background: var(--panel-alt);
  border: 2px solid transparent;
  cursor: pointer;
  opacity: 0.78;
  transition: all .2s ease;
}

.thumbs img:hover,
.thumbs img.active {
  opacity: 1;
  border-color: var(--ac);
  transform: translateY(-2px);
}

table {
  width: 100%;
  border-collapse: collapse;
  background: var(--panel);
  border-radius: 14px;
  overflow: hidden;
  border: 1px solid var(--line);
}

td, th {
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  vertical-align: middle;
}

tr:last-child td { border-bottom: none; }

.pager {
  margin: 40px 0 8px;
  display: flex;
  justify-content: center;
  gap: 16px;
}

footer {
  text-align: center;
  color: var(--mut);
  font-size: 13px;
  letter-spacing: 0.05em;
  padding: 40px 20px;
  border-top: 1px solid var(--line);
  background: #f5efe6;
}

@media (max-width: 720px) {
  .two { grid-template-columns: 1fr; }
  header { padding: 14px 16px; }
  header .logo { font-size: 22px; }
  .hero { padding: 56px 16px 44px; }
}
`;

const js = `
(function() {
  var bar = document.getElementById('progress');
  window.addEventListener('scroll', function() {
    var h = document.documentElement;
    var pct = (h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)) * 100;
    if (bar) bar.style.width = pct + '%';
  }, { passive: true });

  var mainImg = document.querySelector('.two > div:first-child img:first-of-type');
  var thumbs = document.querySelectorAll('.thumbs img');
  if (mainImg && thumbs.length) {
    thumbs.forEach(function(th, i) {
      if (i === 0) th.classList.add('active');
      th.addEventListener('click', function() {
        mainImg.src = th.src;
        thumbs.forEach(function(x) { x.classList.remove('active'); });
        th.classList.add('active');
      });
    });
  }
})();
`;

export function shop(title: string, body: string, o: { cart: number; desc?: string; q?: string }) {
  return `<!doctype html><html lang="${CONFIG.storeLang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | ${esc(CONFIG.storeName)}</title>
<meta name="description" content="${esc((o.desc || t('heroSub')).slice(0, 155))}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<style>${css}</style></head><body>
<div id="progress"></div>
<header>
  <a class="logo" href="/">${esc(CONFIG.storeName)}</a>
  <form action="/products"><input name="q" value="${esc(o.q || '')}" placeholder="${t('searchPlaceholder')}"><button>${t('search')}</button></form>
  <a href="/cart">${t('cart')} (${o.cart})</a>
</header>
<main>${body}</main>
<footer>${esc(CONFIG.storeName)} · ${t('footer')}</footer>
<script>${js}</script>
</body></html>`;
}