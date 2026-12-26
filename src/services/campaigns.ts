import { esc } from '../views/layout';
import { t } from '../store/text';
import { todayWib } from './shop';
import { BOT } from './traffic';
import { CSQL } from './campaign-sql';

export const HEX = /^#[0-9a-fA-F]{6}$/;
// Only same-site paths or https links. Quotes, brackets and backslashes are refused so a link can never break out of HTML or CSS.
export const okUrl = (u: string) => u.length <= 500 && /^(https:\/\/[^\s"'<>()\\]+|\/[^\/\s"'<>()\\][^\s"'<>()\\]*)$/.test(u);
const isLight = (h: string) => (0.299 * parseInt(h.slice(1, 3), 16) + 0.587 * parseInt(h.slice(3, 5), 16) + 0.114 * parseInt(h.slice(5, 7), 16)) / 255 > 0.5;

const CSS = `.cs{position:relative;margin-bottom:32px}
.cs-track{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;border-radius:24px;border:1px solid var(--line);box-shadow:var(--shadow-sm)}
.cs-track::-webkit-scrollbar{display:none}.cs-slide{flex:0 0 100%;scroll-snap-align:start}
.cs-text{min-height:300px;display:flex;align-items:center;padding:48px 64px;background-size:cover;background-position:center;background-image:linear-gradient(90deg,var(--ov,transparent),transparent 75%),var(--d,none)}
.cs-copy{max-width:560px}.cs-copy h2{font-size:clamp(30px,4.5vw,52px);line-height:1.08;margin:0 0 10px;font-weight:600;color:inherit}
.cs-copy p{margin:0 0 20px;font-size:17px;opacity:.92}
.cs-code{display:inline-flex;gap:8px;align-items:center;border:1.5px dashed currentColor;border-radius:10px;padding:6px 8px 6px 14px;margin:0 12px 12px 0;font-weight:700;letter-spacing:.08em}
.cs-code button,.cs-code button:hover{background:transparent;border:1px solid currentColor;color:inherit;padding:4px 12px;font-size:12px;transform:none;box-shadow:none}
.cs-btn{display:inline-block;padding:12px 26px;border-radius:999px;font-size:13px;font-weight:600;letter-spacing:.06em;text-transform:uppercase}
.cs-img img{width:100%;display:block}
.cs-arrow,.cs-arrow:hover{position:absolute;top:50%;transform:translateY(-50%);width:42px;height:42px;padding:0;border-radius:50%;background:rgba(255,255,255,.88);color:#1f1a17;border:1px solid var(--line);font-size:18px;line-height:1;box-shadow:var(--shadow-sm)}
.cs-prev{left:12px}.cs-next{right:12px}
.cs-dots{position:absolute;left:0;right:0;bottom:12px;display:flex;justify-content:center;gap:8px}
.cs-dot,.cs-dot:hover{width:9px;height:9px;padding:0;border-radius:50%;border:0;background:rgba(255,255,255,.55);box-shadow:0 0 0 1px rgba(0,0,0,.25);transform:none}.cs-dot.on{background:#fff;width:22px;border-radius:9px}
@media(max-width:720px){.cs-text{padding:36px 24px 44px;min-height:260px;background-image:linear-gradient(90deg,var(--ov,transparent),transparent 75%),var(--m,var(--d,none))}.cs-arrow{display:none}}`;

const JS = `(function(){var s=document.querySelector('.cs');if(!s)return;var t=s.querySelector('.cs-track'),n=t.children.length,dots=s.querySelectorAll('.cs-dot');
function idx(){return Math.round(t.scrollLeft/t.clientWidth)}function go(i){t.scrollTo({left:((i%n)+n)%n*t.clientWidth,behavior:'smooth'})}
function mark(){var i=idx();dots.forEach(function(d,k){d.classList.toggle('on',k===i)})}t.addEventListener('scroll',mark,{passive:true});mark();
var p=s.querySelector('.cs-prev'),x=s.querySelector('.cs-next');if(p)p.onclick=function(){go(idx()-1)};if(x)x.onclick=function(){go(idx()+1)};
dots.forEach(function(d,k){d.onclick=function(){go(k)}});var h=false;s.addEventListener('mouseenter',function(){h=true});s.addEventListener('mouseleave',function(){h=false});
s.addEventListener('touchstart',function(){h=true},{passive:true});
if(n>1&&!matchMedia('(prefers-reduced-motion: reduce)').matches)setInterval(function(){if(!h&&!document.hidden)go(idx()+1)},6000);
s.querySelectorAll('[data-copy]').forEach(function(b){b.onclick=function(){var c=b.getAttribute('data-copy');if(navigator.clipboard)navigator.clipboard.writeText(c).then(function(){b.textContent=b.getAttribute('data-done')})}})})();`;

function slide(c: any) {
  const link = c.link_url && okUrl(c.link_url) ? `/c/${c.id}` : '';
  if (c.mode === 'image') {
    const img = `<picture>${c.image_mobile_url && okUrl(c.image_mobile_url) ? `<source media="(max-width:720px)" srcset="${esc(c.image_mobile_url)}">` : ''}<img src="${esc(c.image_url)}" alt="${esc(c.alt_text || c.title || c.name)}"></picture>`;
    return `<div class="cs-slide cs-img">${link ? `<a href="${link}">${img}</a>` : img}</div>`;
  }
  const bg = HEX.test(c.bg_color) ? c.bg_color : '#1f1a17', fg = HEX.test(c.text_color) ? c.text_color : '#ffffff';
  const d = c.image_url && okUrl(c.image_url) ? c.image_url : '', m = c.image_mobile_url && okUrl(c.image_mobile_url) ? c.image_mobile_url : '';
  const style = `background-color:${bg};color:${fg};${d ? `--d:url('${d}');--ov:${isLight(fg) ? 'rgba(0,0,0,.5)' : 'rgba(255,255,255,.6)'};` : ''}${m ? `--m:url('${m}');` : ''}`;
  return `<div class="cs-slide"><div class="cs-text" style="${esc(style)}"><div class="cs-copy"><h2>${esc(c.title)}</h2>${c.subtitle ? `<p>${esc(c.subtitle)}</p>` : ''}
    ${c.promo_code ? `<span class="cs-code">${t('useCode')} <b>${esc(c.promo_code)}</b><button type="button" data-copy="${esc(c.promo_code)}" data-done="${t('copied')}">${t('copy')}</button></span>` : ''}
    ${link ? `<a class="cs-btn" href="${link}" style="background:${fg};color:${bg}">${esc(c.button_text || t('shopNow'))}</a>` : ''}</div></div></div>`;
}

// Returns the carousel HTML for the home page, or '' when no campaign is live.
export async function campaignCarousel(c: any): Promise<string> {
  const db = c.env.DB as D1Database;
  const rows = (await db.prepare(CSQL.live).bind(todayWib()).all<any>()).results;
  if (!rows.length) return '';
  const ua = c.req.header('user-agent') || '';
  if (ua && !BOT.test(ua))
    c.executionCtx.waitUntil(db.prepare(`UPDATE campaigns SET views=views+1 WHERE id IN (${rows.map(() => '?').join(',')})`).bind(...rows.map((r) => r.id)).run().catch(() => {}));
  const many = rows.length > 1;
  return `<style>${CSS}</style><section class="cs" aria-roledescription="carousel" aria-label="Promo"><div class="cs-track">${rows.map(slide).join('')}</div>
    ${many ? `<button class="cs-arrow cs-prev" type="button" aria-label="Previous">&#8249;</button><button class="cs-arrow cs-next" type="button" aria-label="Next">&#8250;</button>
    <div class="cs-dots">${rows.map((_, i) => `<button class="cs-dot" type="button" aria-label="Slide ${i + 1}"></button>`).join('')}</div>` : ''}</section><script>${JS}</script>`;
}
