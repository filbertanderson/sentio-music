import { CONFIG } from '../config';
import { esc } from './layout';
import { t } from '../store/text';

const css = `
:root {
  color-scheme: light;
  --bg: #faf7f2;
  --panel: #ffffff;
  --panel-alt: #f3ede3;
  --header: rgba(250, 247, 242, 0.90);
  --line: #e6ddd0;
  --tx: #1f1a17;
  --mut: #6f6459;
  --ac: #a67c37;
  --ac-hover: #8d672b;
  --ac-ink: #ffffff;
  --shadow-sm: 0 4px 16px rgba(31, 26, 23, 0.05);
  --shadow-md: 0 14px 36px rgba(31, 26, 23, 0.10);
}

[data-theme="dark"] {
  color-scheme: dark;
  --bg: #141210;
  --panel: #1e1a17;
  --panel-alt: #28231e;
  --header: rgba(20, 18, 16, 0.90);
  --line: #332d27;
  --tx: #f5efe6;
  --mut: #aba093;
  --ac: #d4a857;
  --ac-hover: #e3bd72;
  --shadow-sm: 0 4px 16px rgba(0, 0, 0, 0.28);
  --shadow-md: 0 14px 36px rgba(0, 0, 0, 0.42);
}

* { box-sizing: border-box; }

html { scroll-behavior: smooth; }

body {
  margin: 0;
  font: 15px/1.6 'DM Sans', system-ui, -apple-system, sans-serif;
  background: var(--bg);
  color: var(--tx);
  transition: background .25s ease, color .25s ease;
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
  padding: 12px 28px;
  border-bottom: 1px solid var(--line);
  background: var(--header);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

header .logo {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

header .logo img {
  height: 48px;
  width: auto;
  display: block;
}

.logo-light { display: block; }
.logo-dark { display: none; }
[data-theme="dark"] .logo-light { display: none !important; }
[data-theme="dark"] .logo-dark { display: block !important; }

.top-nav {
  display: flex;
  gap: 20px;
  align-items: center;
  flex-wrap: wrap;
}

.top-nav a {
  color: var(--tx);
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 4px 0;
  border-bottom: 2px solid transparent;
  transition: all .18s ease;
}

.top-nav a:hover {
  color: var(--ac);
  border-bottom-color: var(--ac);
}

/* Interactive Games Dropdown */
.nav-dd {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.nav-dd-btn {
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  color: var(--tx);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 4px 0;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  transition: all .18s ease;
}

.nav-dd-btn:hover,
.nav-dd.open .nav-dd-btn {
  background: transparent;
  border-color: transparent;
  border-bottom-color: var(--ac);
  color: var(--ac);
  transform: none;
  box-shadow: none;
}

.nav-dd-btn svg {
  transition: transform .18s ease;
}

.nav-dd.open .nav-dd-btn svg,
.nav-dd:hover .nav-dd-btn svg {
  transform: rotate(180deg);
}

.nav-dd-menu {
  position: absolute;
  top: calc(100% + 12px);
  left: 0;
  min-width: 248px;
  padding: 8px;
  border-radius: 14px;
  background: var(--panel);
  border: 1px solid var(--line);
  box-shadow: var(--shadow-md);
  opacity: 0;
  visibility: hidden;
  transform: translateY(-6px);
  transition: opacity .16s ease, transform .16s ease, visibility .16s ease;
  z-index: 90;
}

.nav-dd:hover .nav-dd-menu,
.nav-dd:focus-within .nav-dd-menu,
.nav-dd.open .nav-dd-menu {
  opacity: 1;
  visibility: visible;
  transform: translateY(0);
}

.nav-dd-menu a {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 12px;
  border-radius: 10px;
  border-bottom: none;
  text-transform: none;
  letter-spacing: 0;
  color: var(--tx);
}

.nav-dd-menu a:hover {
  background: var(--panel-alt);
  color: var(--ac);
  border-bottom: none;
}

.nav-dd-menu a strong {
  font-size: 13.5px;
  font-weight: 600;
}

.nav-dd-menu a small {
  font-size: 12px;
  color: var(--mut);
  font-weight: 400;
}

header form {
  flex: 1;
  min-width: 180px;
  max-width: 360px;
  margin-left: auto;
  display: flex;
  gap: 8px;
}

header input {
  flex: 1;
  border-radius: 999px;
  padding: 9px 16px;
  background: var(--panel);
  color: var(--tx);
  border: 1px solid var(--line);
  box-shadow: inset 0 1px 2px rgba(31, 26, 23, 0.03);
}

header input:focus {
  outline: none;
  border-color: var(--ac);
  box-shadow: 0 0 0 3px rgba(166, 124, 55, 0.14);
}

.hdr-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.theme-btn {
  background: var(--panel);
  border: 1px solid var(--line);
  color: var(--tx);
  border-radius: 999px;
  padding: 8px 14px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.theme-btn:hover {
  border-color: var(--ac);
  color: var(--ac);
  background: var(--panel-alt);
}

header a[href="/cart"], header a[href="/account"] {
  font-size: 12.5px;
  font-weight: 500;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 8px 16px;
  border: 1px solid var(--line);
  background: var(--panel);
  color: var(--tx);
  border-radius: 999px;
  transition: all .2s ease;
  white-space: nowrap;
}

header a[href="/cart"]:hover, header a[href="/account"]:hover {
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
input, select, textarea, button, .btn {
  font: inherit;
  padding: 10px 16px;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: var(--panel);
  color: var(--tx);
  transition: all .2s ease;
}

input:focus, select:focus, textarea:focus {
  outline: none;
  border-color: var(--ac);
  box-shadow: 0 0 0 3px rgba(166, 124, 55, 0.14);
}

button, .btn {
  background: var(--tx);
  border-color: var(--tx);
  color: var(--bg);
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
  color: #ffffff;
  transform: translateY(-1px);
  box-shadow: var(--shadow-sm);
}

button.sec, .btn.sec {
  background: var(--panel);
  color: var(--tx);
  border-color: var(--line);
}

button:disabled {
  opacity: .4;
  cursor: not-allowed;
  transform: none;
  box-shadow: none;
}

.card {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 24px;
  box-shadow: var(--shadow-sm);
}

/* Hero & Readable Gradient Overlay */
.hero {
  position: relative;
  padding: 88px 24px 72px;
  text-align: center;
  margin-bottom: 36px;
  border-radius: 24px;
  background:
    radial-gradient(ellipse at top center, rgba(166, 124, 55, 0.12) 0%, rgba(250, 247, 242, 0) 68%),
    linear-gradient(180deg, var(--panel) 0%, var(--panel-alt) 100%);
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

.hero-overlay {
  position: relative;
  overflow: hidden;
}

.hero-overlay::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, rgba(20, 18, 16, 0.80) 0%, rgba(20, 18, 16, 0.30) 62%, transparent 100%);
  pointer-events: none;
}

.trust-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 14px;
  margin: 24px 0 36px;
}

.trust-item {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 14px 18px;
  font-size: 13.5px;
  color: var(--mut);
  text-align: center;
}

.trust-item b {
  color: var(--tx);
  display: block;
  margin-bottom: 2px;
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

.pc:hover img { transform: scale(1.04); }
.pc div { padding: 16px 18px 20px; }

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
  padding: 40px 20px;
  border-top: 1px solid var(--line);
  background: var(--panel-alt);
}

footer .about-blurb {
  max-width: 560px;
  margin: 0 auto 12px;
  font-size: 13.5px;
  line-height: 1.6;
}

@media (max-width: 860px) {
  header form { order: 3; max-width: none; width: 100%; margin-left: 0; }
  .top-nav { gap: 14px; }
}

@media (max-width: 720px) {
  .two { grid-template-columns: 1fr; }
  header { padding: 14px 16px; }
  header .logo img { height: 40px; }
  .hero { padding: 56px 16px 44px; }
}
`;

const headJs = `
(function() {
  var saved = localStorage.getItem('sentio_theme') || 'light';
  if (saved === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  window.toggleTheme = function() {
    var cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    var next = cur === 'dark' ? 'light' : 'dark';
    if (next === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');
    localStorage.setItem('sentio_theme', next);
    var b = document.getElementById('theme-btn');
    if (b) b.textContent = next === 'dark' ? 'Light' : 'Dark';
  };
})();
`;

const js = `
(function() {
  var b = document.getElementById('theme-btn');
  if (b) b.textContent = document.documentElement.getAttribute('data-theme') === 'dark' ? 'Light' : 'Dark';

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

  var dd = document.getElementById('games-dd');
  if (dd) {
    var ddBtn = dd.querySelector('.nav-dd-btn');
    ddBtn.addEventListener('click', function(e) {
      e.stopPropagation();
      var open = dd.classList.toggle('open');
      ddBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', function() {
      dd.classList.remove('open');
      ddBtn.setAttribute('aria-expanded', 'false');
    });
  }
})();
`;

export function shop(title: string, body: string, o: { cart: number; desc?: string; q?: string }) {
  return `<!doctype html><html lang="${CONFIG.storeLang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | ${esc(CONFIG.storeName)}</title>
<meta name="description" content="${esc((o.desc || t('heroSub')).slice(0, 155))}">
<meta name="google-site-verification" content="3K4UDnSarNSDgtYzUHFtxylBJepD7CbhKPELgH7gxmE" />
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet">
<style>${css}</style><script>${headJs}</script></head><body>
<div id="progress"></div>
<header>
  <a class="logo" href="/">
    <img class="logo-light" src="/logo-black.png" alt="${esc(CONFIG.storeName)}">
    <img class="logo-dark" src="/logo-white.png" alt="${esc(CONFIG.storeName)}">
  </a>
  <nav class="top-nav">
    <a href="/products">Shop</a>
    <a href="/#categories">Categories</a>
    <div class="nav-dd" id="games-dd">
      <button type="button" class="nav-dd-btn" aria-expanded="false" aria-haspopup="true">
        Interactive Games
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      </button>
      <div class="nav-dd-menu" role="menu">
        <a href="/ar-music.html" role="menuitem">
          <strong>AR Studio</strong>
          <small>Webcam AR virtual chord instrument</small>
        </a>
        <a href="/rythm-game.html" role="menuitem">
          <strong>Sentio Rhythm</strong>
          <small>Timing trainer &amp; 16-hit calibration</small>
        </a>
      </div>
    </div>
  </nav>
  <form action="/products"><input name="q" value="${esc(o.q || '')}" placeholder="${t('searchPlaceholder')}"><button>${t('search')}</button></form>
  <div class="hdr-right">
    <button id="theme-btn" class="theme-btn" type="button" onclick="toggleTheme()">Dark</button>
    <a href="/account">Account</a>
    <a href="/cart">${t('cart')} (${o.cart})</a>
  </div>
</header>
<main>${body}</main>
<footer>
  <p class="about-blurb"><b>${esc(CONFIG.storeName)}</b> — Curated musical instruments and accessories from Jakarta for students, hobbyists, and performers.</p>
  <div>${esc(CONFIG.storeName)} · ${t('footer')} · <a href="/privacy" style="text-decoration:underline">Privacy Policy</a></div>
</footer>
<script>${js}</script>
</body></html>`;
}