import { Hono } from 'hono';
import type { AppEnv } from '../../types';
import { ensureAuth, requirePerm } from '../../auth/guard';
import { audit } from '../../db/audit';
import { esc, page } from '../../views/layout';
import { todayWib } from '../../services/shop';
import { HEX, okUrl } from '../../services/campaigns';
import { CSQL } from '../../services/campaign-sql';

const r = new Hono<AppEnv>();
r.use('/campaigns', ensureAuth);
r.use('/campaigns/*', ensureAuth);

const COLORS: Record<string, string> = { Live: '#2f7d3b', Scheduled: '#a67c37', Ended: '#6f6459', Off: '#6f6459', 'Needs content': '#b9382c' };
const statusOf = (c: any, today: string) => !c.is_active ? 'Off'
  : !((c.mode === 'text' && c.title) || (c.mode === 'image' && c.image_url)) ? 'Needs content'
  : c.starts_at && c.starts_at > today ? 'Scheduled' : c.ends_at && c.ends_at < today ? 'Ended' : 'Live';
const BTN = 'display:inline-block;padding:6px 14px;border-radius:999px;background:var(--panel);border:1px solid var(--line);color:var(--tx);font-size:13px';

// ---------- List with performance ----------
r.get('/campaigns', requirePerm('campaign.view'), async (c) => {
  const auth = c.get('auth'), can = auth.perms.has('campaign.manage'), today = todayWib();
  const rows = (await c.env.DB.prepare(CSQL.list).all<any>()).results;
  const body = rows.map((x) => { const s = statusOf(x, today); return `<tr><td><b>${esc(x.name)}</b><br><small>${x.mode === 'image' ? 'Finished image' : 'Text banner'}${x.promo_code ? ' · code ' + esc(x.promo_code) : ''}</small></td>
    <td><b style="color:${COLORS[s]}">${s}</b></td><td><small>${esc(x.starts_at || 'any time')} to ${esc(x.ends_at || 'no end')}</small></td><td>${x.priority}</td>
    <td>${x.views}</td><td>${x.clicks}</td><td>${x.views ? (x.clicks * 100 / x.views).toFixed(1) + '%' : '-'}</td>
    <td style="white-space:nowrap">${can ? `<a href="/admin/campaigns/${x.id}" style="${BTN}">Edit</a>
    <form method="post" action="/admin/campaigns/${x.id}/toggle" class="inline"><button class="sec">${x.is_active ? 'Turn off' : 'Turn on'}</button></form>
    <form method="post" action="/admin/campaigns/${x.id}/duplicate" class="inline"><button class="sec">Duplicate</button></form>` : ''}</td></tr>`; }).join('');
  return c.html(page('Campaigns', `<p><small>Live campaigns rotate in a carousel at the top of the home page, highest priority first (up to 6). Views count home page loads while a campaign is live; clicks count the banner button.</small></p>
    ${can ? '<p><a href="/admin/campaigns/new"><button type="button">New campaign</button></a></p>' : ''}
    <table><tr><th>Campaign</th><th>Status</th><th>Dates (Jakarta)</th><th>Priority</th><th>Views</th><th>Clicks</th><th>CTR</th><th></th></tr>${body || '<tr><td colspan="8">No campaigns yet.</td></tr>'}</table>`, auth));
});

// ---------- Form ----------
const inp = (n: string, l: string, v: unknown, x = '') => `<label>${l}</label><input name="${n}" value="${esc(v ?? '')}" ${x} style="width:100%">`;
const PREVIEW_JS = `(function(){var f=document.getElementById('cf'),pv=document.getElementById('pv');if(!f||!pv)return;
function v(n){return f.elements[n]?f.elements[n].value:''}
function lum(h){var r=parseInt(h.substr(1,2),16),g=parseInt(h.substr(3,2),16),b=parseInt(h.substr(5,2),16);return(0.299*r+0.587*g+0.114*b)/255}
function ok(u){return u.indexOf('https://')===0||(u.charAt(0)==='/'&&u.charAt(1)!=='/')}
function mk(t,css,txt){var e=document.createElement(t);if(css)e.style.cssText=css;if(txt)e.textContent=txt;return e}
function upd(){var m=f.elements.mode.value;
document.querySelectorAll('[data-m]').forEach(function(e){e.style.display=e.getAttribute('data-m')===m?'':'none'});
pv.textContent='';var u=v('image_url');
if(m==='image'){if(ok(u)){var i=mk('img','width:100%;display:block');i.src=u;pv.appendChild(i)}else pv.appendChild(mk('p','padding:24px;color:#6f6459','Add a banner image link, or upload one after saving.'));return}
var bg=v('bg_color'),fg=v('text_color'),d=mk('div','min-height:220px;display:flex;align-items:center;padding:32px 40px;background-size:cover;background-position:center;background-color:'+bg+';color:'+fg);
if(ok(u)){d.style.backgroundImage='linear-gradient(90deg,'+(lum(fg)>0.5?'rgba(0,0,0,.5)':'rgba(255,255,255,.6)')+',transparent 75%),url("'+u.split('"').join('')+'")'}
var c=mk('div','max-width:520px');c.appendChild(mk('h2','margin:0 0 8px;font-size:30px;line-height:1.1;color:inherit',v('title')||'Your title'));
if(v('subtitle'))c.appendChild(mk('p','margin:0 0 16px',v('subtitle')));
if(v('promo_code'))c.appendChild(mk('span','display:inline-block;border:1.5px dashed currentColor;border-radius:10px;padding:6px 14px;margin:0 12px 12px 0;font-weight:700','Gunakan kode '+v('promo_code').toUpperCase()));
if(v('link_url'))c.appendChild(mk('span','display:inline-block;padding:11px 24px;border-radius:999px;font-weight:600;background:'+fg+';color:'+bg,v('button_text')||'Belanja sekarang'));
d.appendChild(c);pv.appendChild(d)}
f.addEventListener('input',upd);f.addEventListener('change',upd);upd()})();`;

async function formPage(c: any, v: any, err = '') {
  const auth = c.get('auth'), db = c.env.DB as D1Database, id = v.id as number | undefined;
  const cats = (await db.prepare('SELECT name,slug FROM categories ORDER BY name').all<any>()).results;
  const brands = (await db.prepare('SELECT name,slug FROM brands ORDER BY name').all<any>()).results;
  const links = [['/products', 'All products'], ...cats.map((x) => [`/products?category=${x.slug}`, x.name]), ...brands.map((x) => [`/products?brand=${x.slug}`, x.name]), ['/cart', 'Cart']];
  const mode = v.mode === 'image' ? 'image' : 'text';
  const up = (slot: string, label: string) => `<form method="post" action="/admin/campaigns/${id}/image/${slot}" enctype="multipart/form-data" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:8px">
    <input type="file" name="file" accept="image/jpeg,image/png,image/webp,image/gif" required><button class="sec">${label}</button></form>`;
  return page(id ? 'Edit campaign' : 'New campaign', `${err ? `<p class="err">${esc(err)}</p>` : ''}
    <form method="post" id="cf" action="${id ? `/admin/campaigns/${id}` : '/admin/campaigns'}"><div class="card">
    ${inp('name', 'Internal name (only your team sees this)', v.name, 'required maxlength="80"')}
    <label>Banner type</label><label style="display:inline;margin-right:18px"><input type="radio" name="mode" value="text" ${mode === 'text' ? 'checked' : ''}> Text over a colour or image</label>
    <label style="display:inline"><input type="radio" name="mode" value="image" ${mode === 'image' ? 'checked' : ''}> Finished banner image</label>
    <div data-m="text">${inp('title', 'Title', v.title, 'maxlength="80"')}${inp('subtitle', 'Subtitle (optional)', v.subtitle, 'maxlength="160"')}
    ${inp('promo_code', 'Promo code to show (optional; must already exist under Promo codes)', v.promo_code, 'maxlength="20"')}
    <label>Background colour</label><input type="color" name="bg_color" value="${esc(HEX.test(v.bg_color) ? v.bg_color : '#1f1a17')}" style="width:80px;padding:2px">
    <label>Text colour</label><input type="color" name="text_color" value="${esc(HEX.test(v.text_color) ? v.text_color : '#ffffff')}" style="width:80px;padding:2px">
    ${inp('button_text', 'Button text (default: Belanja sekarang)', v.button_text, 'maxlength="30"')}</div>
    <div data-m="image">${inp('alt_text', 'Description of the image (for screen readers)', v.alt_text, 'maxlength="160"')}</div>
    ${inp('link_url', 'Link when clicked (optional)', v.link_url, 'list="links" placeholder="/products?category=guitars or https://..."')}<datalist id="links">${links.map(([u, n]) => `<option value="${esc(u)}">${esc(n)}</option>`).join('')}</datalist>
    ${inp('image_url', 'Image link (desktop)', v.image_url, 'placeholder="https://... or upload after saving"')}${inp('image_mobile_url', 'Image link (phone, optional)', v.image_mobile_url)}
    <label>Start date (optional)</label><input type="date" name="starts_at" value="${esc(v.starts_at || '')}"><label>End date, inclusive (optional)</label><input type="date" name="ends_at" value="${esc(v.ends_at || '')}">
    <label>Priority (-100 to 100; higher shows first)</label><input type="number" name="priority" min="-100" max="100" value="${esc(v.priority ?? 0)}" style="width:100px">
    <label><input type="checkbox" name="is_active" value="1" ${v.is_active === 0 || v.is_active === '0' ? '' : 'checked'}> Switched on</label>
    <p><button>Save campaign</button> <a href="/admin/campaigns">Back</a></p></div></form>
    <div class="card"><b>Preview</b><div id="pv" style="border-radius:16px;overflow:hidden;margin-top:10px;border:1px solid var(--line)"></div>
    <small>Recommended sizes: desktop 1600 × 600 px, phone 900 × 700 px. JPG, PNG, WebP or GIF, up to 5 MB.</small></div>
    ${id ? `<div class="card"><b>Upload images</b>${up('desktop', 'Upload desktop image')}${up('mobile', 'Upload phone image')}</div>` : '<p><small>Save the campaign first to upload image files.</small></p>'}
    <script>${PREVIEW_JS}</script>`, auth);
}

const DEFAULTS = { mode: 'text', bg_color: '#1f1a17', text_color: '#ffffff', priority: 0, is_active: 1 };
r.get('/campaigns/new', requirePerm('campaign.manage'), async (c) => c.html(await formPage(c, DEFAULTS)));
r.get('/campaigns/:id', requirePerm('campaign.manage'), async (c) => {
  const x = await c.env.DB.prepare('SELECT * FROM campaigns WHERE id=?').bind(Number(c.req.param('id'))).first<any>();
  return x ? c.html(await formPage(c, x)) : c.text('Not found', 404);
});

// ---------- Validation ----------
function readForm(f: any) {
  const g = (k: string, n = 200) => String(f[k] ?? '').trim().slice(0, n);
  const d: Record<string, any> = { name: g('name', 80), mode: f.mode === 'image' ? 'image' : 'text', title: g('title', 80), subtitle: g('subtitle', 160),
    button_text: g('button_text', 30), link_url: g('link_url', 300), promo_code: g('promo_code', 20).toUpperCase(), bg_color: g('bg_color', 7) || '#1f1a17',
    text_color: g('text_color', 7) || '#ffffff', image_url: g('image_url', 500), image_mobile_url: g('image_mobile_url', 500), alt_text: g('alt_text', 160),
    starts_at: g('starts_at', 10), ends_at: g('ends_at', 10), priority: Math.max(-100, Math.min(100, Math.trunc(Number(f.priority)) || 0)), is_active: f.is_active ? 1 : 0 };
  const date = /^\d{4}-\d{2}-\d{2}$/;
  const err = !d.name ? 'Give the campaign an internal name.'
    : !HEX.test(d.bg_color) || !HEX.test(d.text_color) ? 'Colours must look like #1f1a17.'
    : d.link_url && !okUrl(d.link_url) ? 'The link must start with / (a page on your shop) or https://'
    : (d.image_url && !okUrl(d.image_url)) || (d.image_mobile_url && !okUrl(d.image_mobile_url)) ? 'Image links must start with / or https://'
    : d.promo_code && !/^[A-Z0-9_-]{3,20}$/.test(d.promo_code) ? 'A promo code can only use letters, numbers, - and _.'
    : (d.starts_at && !date.test(d.starts_at)) || (d.ends_at && !date.test(d.ends_at)) ? 'Please pick valid dates.'
    : d.starts_at && d.ends_at && d.ends_at < d.starts_at ? 'The end date is before the start date.'
    : d.mode === 'text' && !d.title ? 'Text banners need a title.' : '';
  for (const k of Object.keys(d)) if (d[k] === '') d[k] = null;
  return { d, err };
}

async function checked(c: any, f: any) {
  const { d, err } = readForm(f);
  if (err) return { d, err };
  if (d.promo_code && !(await c.env.DB.prepare('SELECT 1 x FROM promo_codes WHERE code=?').bind(d.promo_code).first()))
    return { d, err: `The promo code ${d.promo_code} does not exist yet. Create it under Promo codes first.` };
  return { d, err: '' };
}

r.post('/campaigns', requirePerm('campaign.manage'), async (c) => {
  const f = await c.req.parseBody(), { d, err } = await checked(c, f);
  if (err) return c.html(await formPage(c, { ...f, ...d }, err), 400);
  const keys = Object.keys(d), auth = c.get('auth');
  const res = await c.env.DB.prepare(`INSERT INTO campaigns (${keys.join(',')},created_by) VALUES (${keys.map(() => '?').join(',')},?)`).bind(...keys.map((k) => d[k]), auth.id).run();
  await audit(c.env.DB, auth.id, 'campaign.create', 'campaign', res.meta.last_row_id, { name: d.name });
  return c.redirect(`/admin/campaigns/${res.meta.last_row_id}`);
});

r.post('/campaigns/:id', requirePerm('campaign.manage'), async (c) => {
  const id = Number(c.req.param('id')), f = await c.req.parseBody(), { d, err } = await checked(c, f);
  if (err) return c.html(await formPage(c, { ...f, ...d, id }, err), 400);
  const keys = Object.keys(d);
  await c.env.DB.prepare(`UPDATE campaigns SET ${keys.map((k) => k + '=?').join(',')},updated_at=datetime('now') WHERE id=?`).bind(...keys.map((k) => d[k]), id).run();
  await audit(c.env.DB, c.get('auth').id, 'campaign.update', 'campaign', id, { name: d.name });
  return c.redirect(`/admin/campaigns/${id}`);
});

r.post('/campaigns/:id/toggle', requirePerm('campaign.manage'), async (c) => {
  const id = Number(c.req.param('id'));
  await c.env.DB.prepare(`UPDATE campaigns SET is_active=1-is_active,updated_at=datetime('now') WHERE id=?`).bind(id).run();
  await audit(c.env.DB, c.get('auth').id, 'campaign.toggle', 'campaign', id);
  return c.redirect('/admin/campaigns');
});

r.post('/campaigns/:id/duplicate', requirePerm('campaign.manage'), async (c) => {
  const id = Number(c.req.param('id')), auth = c.get('auth');
  const res = await c.env.DB.prepare(`INSERT INTO campaigns (name,mode,title,subtitle,button_text,link_url,promo_code,bg_color,text_color,image_url,image_mobile_url,alt_text,starts_at,ends_at,priority,is_active,created_by)
    SELECT name||' (copy)',mode,title,subtitle,button_text,link_url,promo_code,bg_color,text_color,image_url,image_mobile_url,alt_text,starts_at,ends_at,priority,0,? FROM campaigns WHERE id=?`).bind(auth.id, id).run();
  await audit(c.env.DB, auth.id, 'campaign.duplicate', 'campaign', id);
  return c.redirect(res.meta.last_row_id ? `/admin/campaigns/${res.meta.last_row_id}` : '/admin/campaigns');
});

// ---------- Image upload (R2) ----------
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
function sniff(b: Uint8Array, type: string) {
  const s = (a: number[], o = 0) => a.every((x, i) => b[o + i] === x);
  return type === 'image/jpeg' ? s([0xff, 0xd8, 0xff]) : type === 'image/png' ? s([0x89, 0x50, 0x4e, 0x47]) : type === 'image/gif' ? s([0x47, 0x49, 0x46, 0x38])
    : s([0x52, 0x49, 0x46, 0x46]) && s([0x57, 0x45, 0x42, 0x50], 8);
}
r.post('/campaigns/:id/image/:slot', requirePerm('campaign.manage'), async (c) => {
  const id = Number(c.req.param('id')), slot = c.req.param('slot');
  if (slot !== 'desktop' && slot !== 'mobile') return c.text('Bad request', 400);
  if (!c.env.IMAGES) return c.text('R2 storage is not connected. Paste an image link instead.', 500);
  const file = (await c.req.formData()).get('file');
  if (!(file instanceof File) || !file.size) return c.redirect(`/admin/campaigns/${id}`);
  const ext = TYPES[file.type];
  if (!ext) return c.text('Please use a JPG, PNG, WebP or GIF image.', 400);
  if (file.size > 5 * 1024 * 1024) return c.text('The image is larger than 5 MB.', 400);
  const buf = await file.arrayBuffer();
  if (!sniff(new Uint8Array(buf), file.type)) return c.text('That file is not a real ' + ext.toUpperCase() + ' image.', 400);
  const key = `c${id}-${slot}-${Date.now()}.${ext}`;
  await c.env.IMAGES.put(key, buf, { httpMetadata: { contentType: file.type } });
  await c.env.DB.prepare(`UPDATE campaigns SET ${slot === 'mobile' ? 'image_mobile_url' : 'image_url'}=?,updated_at=datetime('now') WHERE id=?`).bind(`/media/${key}`, id).run();
  await audit(c.env.DB, c.get('auth').id, 'campaign.upload_image', 'campaign', id, { slot, key });
  return c.redirect(`/admin/campaigns/${id}`);
});

export default r;
